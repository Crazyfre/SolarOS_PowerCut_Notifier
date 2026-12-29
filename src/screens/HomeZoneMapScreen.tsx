// HomeZoneMapScreen — Option B: Full-Screen Studio Map Geofence Picker.
// Zero API key & zero watermark: uses react-native-webview + MapLibre GL JS 5.2
// with theme-matched OpenFreeMap vector tiles (Positron for Daylight, Dark for
// Twilight/AMOLED). Fixed center home pin: pan the map underneath, adjust the
// continuous 100m–2km radius slider, and everything auto-saves cleanly.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { useApp } from '../context/AppContext';
import { useTheme, BorderRadius, Spacing, Typography } from '../theme';
import { Badge, HeaderAction, RadiusSlider } from '../components/ui';
import { ArrowLeft, Crosshair } from '../components/icons';
import { HomeLoadIcon } from '../components/icons/solar';
import {
  DEFAULT_ZONE_RADIUS_METERS,
  getCurrentLocation,
  getLocationPermissions,
  isGeofenceRegistered,
  MAX_ZONE_RADIUS_METERS,
  MIN_ZONE_RADIUS_METERS,
  normalizeZone,
  requestBackgroundLocationPermission,
  requestForegroundLocationPermission,
} from '../services/geofenceService';
import { GeofenceStore } from '../storage/geofenceStore';
import { haptics } from '../utils/haptics';

// Fallback world-friendly center (Kerala, India — matches KSEB default tariff context)
// used only before a GPS fix is available on a brand-new zone.
const FALLBACK_CENTER = { lat: 10.8505, lng: 76.2711 };

function buildMapHtml(params: {
  lat: number;
  lng: number;
  radius: number;
  dark: boolean;
  ringColor: string;
  bgColor: string;
}) {
  const styleUrl = params.dark
    ? 'https://tiles.openfreemap.org/styles/dark'
    : 'https://tiles.openfreemap.org/styles/positron';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.2.0/dist/maplibre-gl.css" crossorigin="" />
<style>
  html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${params.bgColor}; overflow: hidden; }
  .maplibregl-ctrl-bottom-left, .maplibregl-ctrl-bottom-right, .maplibregl-ctrl-top-right { display: none !important; }
  .sg-user-dot {
    width: 14px; height: 14px; border-radius: 50%;
    background: #2563EB; border: 2.5px solid #FFFFFF;
    box-shadow: 0 0 0 6px rgba(37, 99, 235, 0.25);
  }
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/maplibre-gl@5.2.0/dist/maplibre-gl.js" crossorigin=""></script>
<script>
  (function() {
    if (typeof maplibregl === 'undefined') {
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'error' }));
      return;
    }

    var currentRadius = ${params.radius};
    var styleReady = false;
    var pendingFly = null;
    var pendingUserPos = null;
    var userMarker = null;

    function circleDeltas(lat, radiusMeters) {
      var R = 6371008.8;
      var dLat = (radiusMeters / R) * (180 / Math.PI);
      var dLng = dLat / Math.max(0.01, Math.cos((lat * Math.PI) / 180));
      return { dLat: dLat, dLng: dLng };
    }

    function circleGeoJSON(lng, lat, radiusMeters) {
      var d = circleDeltas(lat, radiusMeters);
      var coords = [];
      for (var i = 0; i <= 64; i++) {
        var a = (i / 64) * Math.PI * 2;
        coords.push([lng + Math.cos(a) * d.dLng, lat + Math.sin(a) * d.dLat]);
      }
      return {
        type: 'Feature',
        properties: {},
        geometry: { type: 'Polygon', coordinates: [coords] }
      };
    }

    function updateCircle() {
      if (!styleReady) return;
      var src = map.getSource('sg-zone');
      if (!src) return;
      var c = map.getCenter();
      src.setData(circleGeoJSON(c.lng, c.lat, currentRadius));
    }

    function fitForRadius(r, animate) {
      var c = map.getCenter();
      var d = circleDeltas(c.lat, r);
      var bounds = new maplibregl.LngLatBounds(
        [c.lng - d.dLng, c.lat - d.dLat],
        [c.lng + d.dLng, c.lat + d.dLat]
      );
      map.fitBounds(bounds, { padding: 48, maxZoom: 17, duration: animate ? 350 : 0 });
    }

    var map = new maplibregl.Map({
      container: 'map',
      style: '${styleUrl}',
      center: [${params.lng}, ${params.lat}],
      zoom: 15.5,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false
    });

    function applyUserPos(lat, lng) {
      if (userMarker) {
        userMarker.setLngLat([lng, lat]);
      } else {
        var el = document.createElement('div');
        el.className = 'sg-user-dot';
        userMarker = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
      }
    }

    map.on('load', function() {
      styleReady = true;
      var c = map.getCenter();
      map.addSource('sg-zone', {
        type: 'geojson',
        data: circleGeoJSON(c.lng, c.lat, currentRadius)
      });
      map.addLayer({
        id: 'sg-zone-fill',
        type: 'fill',
        source: 'sg-zone',
        paint: {
          'fill-color': '${params.ringColor}',
          'fill-opacity': 0.16
        }
      });
      map.addLayer({
        id: 'sg-zone-line',
        type: 'line',
        source: 'sg-zone',
        paint: {
          'line-color': '${params.ringColor}',
          'line-width': 2.2
        }
      });

      if (pendingFly) {
        var pf = pendingFly;
        pendingFly = null;
        window.SG.flyTo(pf.lat, pf.lng, pf.r);
      } else {
        fitForRadius(currentRadius, false);
      }
      if (pendingUserPos) {
        applyUserPos(pendingUserPos.lat, pendingUserPos.lng);
        pendingUserPos = null;
      }
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ready' }));
    });

    map.on('move', updateCircle);

    map.on('moveend', function() {
      updateCircle();
      var c = map.getCenter();
      window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'center',
        lat: Number(c.lat.toFixed(6)),
        lng: Number(c.lng.toFixed(6))
      }));
    });

    window.SG = {
      setRadius: function(r, shouldFit) {
        if (!isFinite(r)) return;
        currentRadius = r;
        updateCircle();
        if (shouldFit) fitForRadius(r, true);
      },
      flyTo: function(lat, lng, r) {
        if (!isFinite(lat) || !isFinite(lng)) return;
        if (isFinite(r)) currentRadius = r;
        if (!styleReady) {
          pendingFly = { lat: lat, lng: lng, r: r };
          return;
        }
        map.jumpTo({ center: [lng, lat] });
        updateCircle();
        if (isFinite(r)) fitForRadius(r, true);
      },
      setUserPos: function(lat, lng) {
        if (!isFinite(lat) || !isFinite(lng)) return;
        if (!styleReady) {
          pendingUserPos = { lat: lat, lng: lng };
          return;
        }
        applyUserPos(lat, lng);
      }
    };
  })();
</script>
</body>
</html>`;
}

function formatRadius(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters % 1000 === 0 ? 0 : 2)} km`;
  return `${meters} m`;
}

export function HomeZoneMapScreen() {
  const { settings, updateSettings, geofenceState } = useApp();
  const { colors, dark, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const webViewRef = useRef<WebView>(null);

  const initialLat = settings.homeZone?.lat ?? FALLBACK_CENTER.lat;
  const initialLng = settings.homeZone?.lng ?? FALLBACK_CENTER.lng;
  const initialRadius = settings.homeZone?.radiusMeters ?? DEFAULT_ZONE_RADIUS_METERS;

  const [center, setCenter] = useState({ lat: initialLat, lng: initialLng });
  const [radius, setRadius] = useState(initialRadius);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [locating, setLocating] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [insideLive, setInsideLive] = useState<boolean | null>(geofenceState.inside);
  const [hasBgLocation, setHasBgLocation] = useState<boolean | null>(null);
  const [isArmed, setIsArmed] = useState<boolean | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savedFadeRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const refreshFenceStatus = useCallback(async () => {
    try {
      const [geo, perms, armed] = await Promise.all([
        GeofenceStore.getState(),
        getLocationPermissions(),
        isGeofenceRegistered(),
      ]);
      if (!mountedRef.current) return;
      setInsideLive(geo.inside);
      setHasBgLocation(perms.background);
      setIsArmed(armed);
    } catch {}
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    refreshFenceStatus();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshFenceStatus();
    });
    return () => {
      mountedRef.current = false;
      sub.remove();
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
    };
  }, [refreshFenceStatus]);

  const persistZone = useCallback(async (lat: number, lng: number, rad: number) => {
    const normalized = normalizeZone(lat, lng, rad);
    if (!normalized) return;
    setSaveState('saving');
    try {
      await updateSettings({
        ...settingsRef.current,
        monitoringMode: 'geofenced',
        homeZone: normalized,
      });
      if (!mountedRef.current) return;
      setSaveState('saved');
      setTimeout(() => { refreshFenceStatus(); }, 400);
      if (savedFadeRef.current) clearTimeout(savedFadeRef.current);
      savedFadeRef.current = setTimeout(() => {
        if (mountedRef.current) setSaveState('idle');
      }, 1400);
    } catch {
      if (mountedRef.current) setSaveState('idle');
    }
  }, [updateSettings]);

  const scheduleSave = useCallback((lat: number, lng: number, rad: number) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      persistZone(lat, lng, rad);
    }, 280);
  }, [persistZone]);

  const recenterToGps = useCallback(async (autoSaveNew = false) => {
    haptics.light();
    setLocating(true);
    try {
      const perms = await getLocationPermissions();
      if (!perms.foreground) {
        const fg = await requestForegroundLocationPermission();
        if (!fg) {
          Alert.alert('Location needed', 'Enable location access to center the map on your home.');
          return;
        }
      }
      if (!perms.background) {
        requestBackgroundLocationPermission().catch(() => {});
      }
      const pos = await getCurrentLocation();
      if (!pos || !mountedRef.current) return;
      setCenter(pos);
      webViewRef.current?.injectJavaScript(
        `window.SG && window.SG.flyTo(${pos.lat}, ${pos.lng}, ${radius}); window.SG && window.SG.setUserPos(${pos.lat}, ${pos.lng}); true;`,
      );
      if (autoSaveNew) {
        persistZone(pos.lat, pos.lng, radius);
      }
    } catch {
      Alert.alert('Location unavailable', 'Could not fetch a GPS fix. Check your device location settings.');
    } finally {
      if (mountedRef.current) setLocating(false);
    }
  }, [radius, persistZone]);

  // On brand-new zone with no saved coordinates, jump smoothly to current GPS fix
  useEffect(() => {
    if (!mapReady || settings.homeZone) return;
    getLocationPermissions().then((p) => {
      if (p.foreground) recenterToGps(true);
    }).catch(() => {});
  }, [mapReady, settings.homeZone, recenterToGps]);

  // Build HTML only once per theme switch so panning never reloads the WebView
  const mapHtml = useMemo(
    () =>
      buildMapHtml({
        lat: initialLat,
        lng: initialLng,
        radius: initialRadius,
        dark,
        ringColor: colors.success,
        bgColor: colors.surface2,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dark],
  );

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'ready') {
        setMapReady(true);
        setMapError(false);
        return;
      }
      if (data.type === 'error') {
        setMapError(true);
        return;
      }
      if (data.type === 'center' && Number.isFinite(data.lat) && Number.isFinite(data.lng)) {
        setCenter({ lat: data.lat, lng: data.lng });
        scheduleSave(data.lat, data.lng, radius);
      }
    } catch {}
  };

  const handleRadiusChange = (nextRadius: number) => {
    setRadius(nextRadius);
    webViewRef.current?.injectJavaScript(`window.SG && window.SG.setRadius(${nextRadius}, false); true;`);
  };

  const handleRadiusCommit = (nextRadius: number) => {
    setRadius(nextRadius);
    webViewRef.current?.injectJavaScript(`window.SG && window.SG.setRadius(${nextRadius}, true); true;`);
    persistZone(center.lat, center.lng, nextRadius);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface2 }]}>
      {/* Full-bleed MapLibre + OpenFreeMap vector map (no API key required) */}
      {!mapError ? (
        <WebView
          ref={webViewRef}
          source={{ html: mapHtml }}
          onMessage={handleMessage}
          onError={() => setMapError(true)}
          javaScriptEnabled
          domStorageEnabled
          originWhitelist={['*']}
          mixedContentMode="never"
          style={[styles.map, { backgroundColor: colors.surface2 }]}
        />
      ) : (
        <View style={[styles.mapFallback, { backgroundColor: colors.surface2 }]}>
          <Text style={[styles.fallbackTitle, { color: colors.textPrimary }]}>
            Map tiles unavailable
          </Text>
          <Text style={[styles.fallbackSub, { color: colors.textSecondary }]}>
            Check your internet connection. You can still tap the GPS button to save your current spot.
          </Text>
        </View>
      )}

      {/* Fixed center Home Pin overlay (tracks the live Leaflet circle center) */}
      <View pointerEvents="none" style={styles.centerPinLayer}>
        <View
          style={[
            styles.pinCore,
            { backgroundColor: colors.surface1, borderColor: colors.brand },
            shadows.raised as object,
          ]}
        >
          <HomeLoadIcon size={19} color={colors.brand} active windowColor={colors.brand} />
        </View>
        <View
          style={[
            styles.radiusFloatPill,
            {
              backgroundColor: colors.surface1,
              borderColor: colors.success,
            },
            shadows.card as object,
          ]}
        >
          <Text style={[styles.radiusFloatText, { color: colors.successText }]}>
            {formatRadius(radius)}
            {insideLive === true ? ' · Inside' : insideLive === false ? ' · Outside' : ''}
          </Text>
        </View>
      </View>

      {/* Top floating controls */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topBar,
          {
            top: Math.max(insets.top, 12) + 8,
            paddingLeft: Math.max(insets.left, Spacing.base),
            paddingRight: Math.max(insets.right, Spacing.base),
          },
        ]}
      >
        <HeaderAction
          onPress={() => navigation.goBack()}
          icon={<ArrowLeft size={19} color={colors.textPrimary} strokeWidth={1.9} />}
          accessibilityLabel="Back to Settings"
        />

        <View
          style={[
            styles.titlePill,
            { backgroundColor: colors.surface1, borderColor: colors.border },
            shadows.card as object,
          ]}
        >
          <Text style={[styles.titlePillText, { color: colors.textPrimary }]}>Home zone</Text>
          {saveState !== 'idle' ? (
            <Badge
              label={saveState === 'saving' ? 'Saving…' : 'Saved'}
              tone={saveState === 'saved' ? 'success' : 'neutral'}
            />
          ) : null}
        </View>

        <HeaderAction
          onPress={() => recenterToGps(true)}
          icon={
            locating ? (
              <ActivityIndicator size="small" color={colors.brand} />
            ) : (
              <Crosshair size={19} color={colors.textPrimary} strokeWidth={1.9} />
            )
          }
          accessibilityLabel="Center map on current location"
        />
      </View>

      {/* Bottom control sheet */}
      <View
        style={[
          styles.sheetWrap,
          {
            paddingBottom: Math.max(insets.bottom, 12) + 6,
            paddingLeft: Math.max(insets.left, Spacing.md),
            paddingRight: Math.max(insets.right, Spacing.md),
          },
        ]}
      >
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface1, borderColor: colors.border },
            shadows.sheet as object,
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />

          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sheetTitle, { color: colors.textPrimary }]}>
                Move map to place home
              </Text>
              <Text style={[styles.sheetSub, { color: colors.textSecondary }]}>
                Changes save automatically when you release
              </Text>
            </View>
            <Text style={[styles.radiusBig, { color: colors.brand }]}>
              {formatRadius(radius)}
            </Text>
          </View>

          <View style={{ marginTop: Spacing.sm }}>
            <RadiusSlider
              min={MIN_ZONE_RADIUS_METERS}
              max={MAX_ZONE_RADIUS_METERS}
              step={25}
              value={radius}
              onChange={handleRadiusChange}
              onCommit={handleRadiusCommit}
            />
            <View style={styles.ticks}>
              <Text style={[styles.tickText, { color: colors.textSecondary }]}>100 m</Text>
              <Text style={[styles.tickText, { color: colors.textSecondary }]}>500 m</Text>
              <Text style={[styles.tickText, { color: colors.textSecondary }]}>1 km</Text>
              <Text style={[styles.tickText, { color: colors.textSecondary }]}>2 km</Text>
            </View>
          </View>

          <View style={[styles.sheetFoot, { borderTopColor: colors.divider }]}>
            {hasBgLocation === false ? (
              <Pressable
                onPress={async () => {
                  const fg = await requestForegroundLocationPermission();
                  if (!fg) {
                    Alert.alert('Location needed', 'Enable location access so SolarGuard can arm your home zone.');
                    return;
                  }
                  const bg = await requestBackgroundLocationPermission();
                  if (!bg) {
                    Alert.alert(
                      'Allow all the time',
                      'Set location permission to "Allow all the time" so Android wakes SolarGuard when you return home.',
                    );
                  }
                  refreshFenceStatus();
                }}
                accessibilityRole="button"
                accessibilityLabel="Grant background location permission"
              >
                <Badge label="Allow location" tone="warning" />
              </Pressable>
            ) : hasBgLocation && isArmed ? (
              <Badge label="Armed" tone="success" live />
            ) : (
              <Badge label={hasBgLocation === null ? 'Checking…' : 'Pending'} tone="neutral" />
            )}
            <Text style={[styles.footText, { color: colors.textSecondary }]}>
              {settings.remotePollingEnabled !== false
                ? 'Siren pauses outside; silent remote checks stay on'
                : 'Everything pauses outside this circle until you return'}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  mapFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing['2xl'],
  },
  fallbackTitle: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.lg,
    marginBottom: Spacing.xs,
  },
  fallbackSub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  centerPinLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinCore: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radiusFloatPill: {
    position: 'absolute',
    transform: [{ translateY: -86 }],
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  radiusFloatText: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: 11.5,
  },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  titlePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 42,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.base,
  },
  titlePillText: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
  },
  sheetWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheet: {
    borderRadius: BorderRadius.stage,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm + 2,
    paddingBottom: Spacing.base,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 2,
    marginBottom: Spacing.md,
  },
  sheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  sheetTitle: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.lg,
    letterSpacing: -0.3,
  },
  sheetSub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 2,
  },
  radiusBig: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.lg,
    fontVariant: ['tabular-nums'],
  },
  ticks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  tickText: {
    fontFamily: Typography.fontFamily.mono,
    fontSize: 10.5,
  },
  sheetFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  footText: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    flex: 1,
  },
});
