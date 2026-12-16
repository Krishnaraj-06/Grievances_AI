'use client'
import { useEffect, useRef, useCallback } from 'react'
import type { CandidateIssue, Hotspot } from '@/types'
import { MAP_PRIORITY_COLOR } from '@/lib/utils'

interface CivicMapProps {
  hotspots: Hotspot[]
  complaints?: Array<{ id: string; latitude?: number; longitude?: number; severity: number; category?: string }>
  selectedIssueId?: string
  onSelectIssue: (id: string) => void
  center?: [number, number]
}

export default function CivicMap({ hotspots, complaints = [], selectedIssueId, onSelectIssue, center }: CivicMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<any>(null)

  const initMap = useCallback(async () => {
    if (!mapRef.current || mapInstance.current) return
    const maplibre = await import('maplibre-gl')
    await import('maplibre-gl/dist/maplibre-gl.css')

    const map = new maplibre.Map({
      container: mapRef.current,
      style: {
        version: 8,
        sources: {
          'osm-tiles': {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [
          { id: 'background', type: 'background', paint: { 'background-color': '#0a0e1a' } },
          { id: 'osm', type: 'raster', source: 'osm-tiles', paint: { 'raster-opacity': 0.25 } },
        ],
      },
      center: center || [73.8567, 18.5204],  // Pune, Maharashtra
      zoom: 11,
    })

    map.on('load', () => {
      // Add complaint points source
      map.addSource('complaints', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        cluster: true,
        clusterMaxZoom: 14,
        clusterRadius: 40,
      })

      // Cluster circles
      map.addLayer({
        id: 'complaint-clusters',
        type: 'circle',
        source: 'complaints',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': ['step', ['get', 'point_count'], '#3b82f6', 5, '#6366f1', 10, '#8b5cf6'],
          'circle-radius': ['step', ['get', 'point_count'], 14, 5, 18, 10, 22],
          'circle-opacity': 0.8,
        },
      })
      map.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'complaints',
        filter: ['has', 'point_count'],
        layout: { 'text-field': '{point_count_abbreviated}', 'text-size': 11, 'text-font': ['Open Sans Bold', 'Arial Unicode MS Bold'] },
        paint: { 'text-color': '#fff' },
      })
      map.addLayer({
        id: 'complaint-points',
        type: 'circle',
        source: 'complaints',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['match', ['get', 'severity'],
            5, '#ef4444', 4, '#f97316', 3, '#eab308', 2, '#22c55e', '#3b82f6'],
          'circle-radius': 5,
          'circle-stroke-width': 1,
          'circle-stroke-color': '#0a0e1a',
          'circle-opacity': 0.85,
        },
      })

      // Issue hotspot source
      map.addSource('hotspots', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({
        id: 'hotspot-radius',
        type: 'circle',
        source: 'hotspots',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, ['/', ['get', 'radius'], 15], 14, ['/', ['get', 'radius'], 4]],
          'circle-opacity': 0.12,
          'circle-stroke-width': 1.5,
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-opacity': 0.5,
        },
      })
      map.addLayer({
        id: 'hotspot-center',
        type: 'circle',
        source: 'hotspots',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': 8,
          'circle-opacity': 0.9,
          'circle-stroke-width': 2,
          'circle-stroke-color': '#0a0e1a',
        },
      })

      // Click handler
      map.on('click', 'hotspot-center', (e: any) => {
        const f = e.features?.[0]
        if (f?.properties?.id) onSelectIssue(f.properties.id)
      })
      map.on('mouseenter', 'hotspot-center', () => { map.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', 'hotspot-center', () => { map.getCanvas().style.cursor = '' })

      // Popup on hover
      const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 12 })
      map.on('mouseenter', 'hotspot-center', (e: any) => {
        const f = e.features?.[0]
        if (!f) return
        const { title, priority, complaint_count } = f.properties
        popup.setLngLat(e.lngLat)
          .setHTML(`<div class="font-semibold text-sm">${title}</div><div class="text-xs text-slate-400 mt-1">${priority} · ${complaint_count} complaints</div>`)
          .addTo(map)
      })
      map.on('mouseleave', 'hotspot-center', () => popup.remove())

      mapInstance.current = map
      updateSources(map, hotspots, complaints)
    })
  }, []) // eslint-disable-line

  const updateSources = (map: any, hs: Hotspot[], cs: typeof complaints) => {
    if (!map.getSource('hotspots')) return

    const hsFeatures = hs.filter(h => h.latitude && h.longitude).map(h => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [h.longitude, h.latitude] },
      properties: {
        id: h.id, title: h.title, priority: h.priority,
        complaint_count: h.complaint_count, radius: h.radius_meters,
        color: MAP_PRIORITY_COLOR[h.priority],
      },
    }))
    map.getSource('hotspots').setData({ type: 'FeatureCollection', features: hsFeatures })

    const cFeatures = cs.filter(c => c.latitude && c.longitude).map(c => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [c.longitude!, c.latitude!] },
      properties: { id: c.id, severity: c.severity, category: c.category },
    }))
    map.getSource('complaints').setData({ type: 'FeatureCollection', features: cFeatures })
  }

  useEffect(() => { initMap() }, [initMap])

  useEffect(() => {
    const map = mapInstance.current
    if (!map || !map.getSource) return
    updateSources(map, hotspots, complaints)
  }, [hotspots, complaints])

  useEffect(() => {
    const map = mapInstance.current
    if (!map || !selectedIssueId) return
    const h = hotspots.find(x => x.id === selectedIssueId)
    if (h?.latitude && h?.longitude) {
      map.flyTo({ center: [h.longitude, h.latitude], zoom: 15, duration: 800 })
    }
  }, [selectedIssueId, hotspots])

  return <div ref={mapRef} className="w-full h-full rounded-xl overflow-hidden" />
}
