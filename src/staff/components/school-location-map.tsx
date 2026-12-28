import MapView, { Circle, Marker } from 'react-native-maps';

/**
 * Native tap-to-pin map for School Location setup. react-native-maps is
 * already in the app (parent bus map), so this needs no new native
 * dependency and stays OTA-safe. Only load this file through
 * `loadSchoolLocationMap`, which falls back to the form when the map
 * cannot run (web, or Android without a Google Maps key).
 */

export type SchoolLocationMapProps = {
  /** Where the map opens. Remount (key) to re-centre. */
  centerLatitude: number;
  centerLongitude: number;
  /** The school pin, when one is set. */
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  onPick: (latitude: number, longitude: number) => void;
};

export function SchoolLocationMap({
  centerLatitude,
  centerLongitude,
  latitude,
  longitude,
  radiusMeters,
  onPick,
}: SchoolLocationMapProps) {
  // Roughly frame the allowed radius: 1 degree latitude is about 111 km.
  const delta = Math.max(0.004, (radiusMeters * 4) / 111_000);
  return (
    <MapView
      style={{ height: 300, borderRadius: 24 }}
      initialRegion={{
        latitude: centerLatitude,
        longitude: centerLongitude,
        latitudeDelta: delta,
        longitudeDelta: delta,
      }}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}
      onPress={(event) => {
        const { latitude: pickedLat, longitude: pickedLng } = event.nativeEvent.coordinate;
        onPick(pickedLat, pickedLng);
      }}
    >
      {latitude !== null && longitude !== null ? (
        <>
          <Circle
            center={{ latitude, longitude }}
            radius={radiusMeters}
            strokeWidth={2}
            strokeColor="rgba(180, 83, 9, 0.9)"
            fillColor="rgba(245, 185, 89, 0.25)"
          />
          <Marker
            coordinate={{ latitude, longitude }}
            title="School location"
            draggable
            onDragEnd={(event) => {
              const { latitude: pickedLat, longitude: pickedLng } = event.nativeEvent.coordinate;
              onPick(pickedLat, pickedLng);
            }}
          />
        </>
      ) : null}
    </MapView>
  );
}
