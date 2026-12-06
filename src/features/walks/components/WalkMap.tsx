'use dom';

import 'leaflet/dist/leaflet.css';

import type { DOMProps } from 'expo/dom';
import L from 'leaflet';
import { useEffect, useRef } from 'react';

import type { WalkMarker, WalkPoint } from '../../../lib/database.types';

/**
 * The route on an OpenStreetMap map.
 *
 * A DOM component (Expo's 'use dom'): on the web it renders inline like any
 * other component, on the phone in a web view — so it is one Leaflet map for
 * both, without a Google Maps key for Android or a second implementation in
 * native map views. Props cross into the web view serialized, which is why
 * it takes plain arrays and colours rather than theme objects.
 *
 * Read-only on purpose: no pan, no zoom buttons. It shows where the walk went;
 * fiddling with a map inside a scrolling screen mostly scrolls the map when
 * you meant to scroll the page.
 */
export default function WalkMap({
  route,
  markers,
  height,
  lineColor,
  dom: _dom,
}: {
  route: WalkPoint[];
  markers: WalkMarker[];
  height: number;
  lineColor: string;
  dom?: DOMProps;
}) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;

    const map = L.map(element, {
      zoomControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
      attributionControl: true,
    });
    map.attributionControl.setPrefix(false);

    // OSM's own tile server: free for light use like this, as long as the
    // attribution stays visible.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap-Mitwirkende',
    }).addTo(map);

    const latLngs = route.map(([lat, lng]) => L.latLng(lat, lng));
    const pins = markers.map((m) => L.latLng(m.lat, m.lng));

    if (latLngs.length > 1) {
      // A white casing under the line keeps it readable over busy streets.
      L.polyline(latLngs, { color: '#FFFFFF', weight: 7, opacity: 0.9 }).addTo(map);
      L.polyline(latLngs, { color: lineColor, weight: 4, opacity: 1 }).addTo(map);
    }
    if (latLngs.length > 0) {
      dot(latLngs[0], '#059669').addTo(map).bindTooltip('Start');
      dot(latLngs[latLngs.length - 1], '#111827').addTo(map).bindTooltip('Ende');
    }
    for (const marker of markers) {
      dot(L.latLng(marker.lat, marker.lng), marker.kind === 'pee' ? '#EAB308' : '#92400E', 7)
        .addTo(map)
        .bindTooltip(marker.kind === 'pee' ? 'Pipi' : 'Kacka');
    }

    const all = [...latLngs, ...pins];
    if (all.length > 1) map.fitBounds(L.latLngBounds(all), { padding: [24, 24], maxZoom: 18 });
    else if (all.length === 1) map.setView(all[0], 17);
    else map.setView([51.16, 10.45], 5); // nothing recorded: Germany

    return () => {
      map.remove();
    };
  }, [route, markers, lineColor]);

  return <div ref={container} style={{ width: '100%', height, borderRadius: 16, overflow: 'hidden' }} />;
}

function dot(at: L.LatLng, color: string, radius = 6) {
  return L.circleMarker(at, { radius, color: '#FFFFFF', weight: 2, fillColor: color, fillOpacity: 1 });
}
