import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { MapStop } from '../lib/mapStops';
import { spread } from '../lib/shared';
import { colors, radius } from '../theme/tokens';
import { MapMark } from './MapMark';
import { Skeleton } from './States';

export interface MapCanvasProps {
  stops: MapStop[];
  selected: string | null;
  onSelect: (key: string) => void;
  height: number;
}

/** Stops draw above the stay (which is everywhere you go home to), the selected pin above all. */
const zOf = (s: MapStop, selected: string | null) =>
  s.key === selected ? 10 : s.kind === 'stay' ? 1 : 5;

const EDGE = { top: 48, right: 48, bottom: 48, left: 48 };

/**
 * The phone's map (Google Maps on Android). Hidden from screen readers: the list under it is the
 * same content and the accessible way in. One finger pans; the page scrolls around it.
 */
export function MapCanvas({ stops, selected, onSelect, height }: MapCanvasProps) {
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false);
  const placed = useMemo(() => spread(stops.map((s) => ({ key: s.key, ...s.place }))), [stops]);
  const route = stops.filter((s) => s.kind === 'stop').map((s) => s.place);

  // The view fits whatever is shown; one place gets a street-level view.
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || stops.length === 0) return;
    const coords = stops.map((s) => ({ latitude: s.place.lat, longitude: s.place.lng }));
    if (coords.length === 1) m.animateCamera({ center: coords[0], zoom: 15 }, { duration: 0 });
    else m.fitToCoordinates(coords, { edgePadding: EDGE, animated: false });
  }, [ready, stops]);

  // Selecting a stop (on the map or in the list) brings it into view.
  useEffect(() => {
    const s = stops.find((x) => x.key === selected);
    if (ready && s)
      map.current?.animateCamera({ center: { latitude: s.place.lat, longitude: s.place.lng } });
  }, [ready, selected, stops]);

  return (
    <View
      style={[styles.box, { height }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        onMapReady={() => setReady(true)}
        toolbarEnabled={false}
        showsBuildings={false}
        showsIndoors={false}
        rotateEnabled={false}
        pitchEnabled={false}
        moveOnMarkerPress={false}
      >
        {stops.map((s) => {
          const p = placed.get(s.key) ?? s.place;
          return (
            <Pin
              // A new snapshot whenever the plate changes (selection, renumbering).
              key={`${s.key}-${s.key === selected}-${s.mark}`}
              stop={s}
              active={s.key === selected}
              coordinate={{ latitude: p.lat, longitude: p.lng }}
              zIndex={zOf(s, selected)}
              onPress={() => onSelect(s.key)}
            />
          );
        })}
        {route.length > 1 && (
          <Polyline
            coordinates={route.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
            strokeColor={colors.sign}
            strokeWidth={3}
            lineDashPattern={[6, 8]}
          />
        )}
      </MapView>
      {!ready && <Skeleton style={StyleSheet.absoluteFill} />}
    </View>
  );
}

/**
 * One plate. Android draws a custom marker from a snapshot of its view, so the snapshot is
 * taken while it mounts (the key remounts it when the plate changes) and then frozen to keep panning smooth.
 */
function Pin({
  stop,
  active,
  coordinate,
  zIndex,
  onPress,
}: {
  stop: MapStop;
  active: boolean;
  coordinate: { latitude: number; longitude: number };
  zIndex: number;
  onPress: () => void;
}) {
  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTracking(false), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker
      coordinate={coordinate}
      zIndex={zIndex}
      onPress={onPress}
      tracksViewChanges={tracking}
      anchor={{ x: 0.5, y: 0.5 }}
    >
      <MapMark stop={stop} active={active} />
    </Marker>
  );
}

const styles = StyleSheet.create({
  box: {
    overflow: 'hidden',
    borderRadius: radius.card,
    backgroundColor: colors.surfaceColumn,
  },
});
