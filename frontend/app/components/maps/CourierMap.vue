
<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type * as Leaflet from 'leaflet'
import { useNexoraApi } from '~/composables/useNexoraApi'

interface CourierLocation {
  id: string
  courierId: string
  latitude: number
  longitude: number
  accuracy: number | null
  recordedAt: string
  courier: {
    id: string
    fullName: string
    phone: string | null
  }
}

const { request } = useNexoraApi()

const mapElement = ref<HTMLDivElement | null>(null)
const loading = ref(true)
const error = ref('')
const locations = ref<CourierLocation[]>([])

let map: Leaflet.Map | null = null
let leaflet: typeof Leaflet | null = null
let markersLayer: Leaflet.LayerGroup | null = null
let refreshTimer: ReturnType<typeof setInterval> | null = null
let hasCenteredMap = false

async function loadLocations() {
  try {
    error.value = ''

    const response = await request('/courier-locations/latest')

    if (!response.ok) {
      throw new Error(`Erreur HTTP ${response.status}`)
    }

    const payload = await response.json()

    locations.value = payload.locations || []

    if (leaflet && markersLayer && map) {
      updateMarkers()
    }
  } catch (err) {
    console.error('Erreur de chargement des positions GPS:', err)
    error.value = 'Impossible de récupérer les positions des livreurs.'
  } finally {
    loading.value = false
  }
}

function updateMarkers() {
  if (!leaflet || !markersLayer || !map) return

  markersLayer.clearLayers()

  for (const location of locations.value) {
    const marker = leaflet.marker(
      [location.latitude, location.longitude],
      {
        icon: leaflet.divIcon({
          className: 'courier-marker-container',
          html: '<div class="courier-marker-dot"></div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        })
      }
    )

    const date = new Date(location.recordedAt).toLocaleString('fr-FR')

    marker.bindPopup(`
      <div style="min-width:180px">
        <strong>${escapeHtml(location.courier.fullName)}</strong>
        <p style="margin:6px 0">
          Téléphone : ${escapeHtml(location.courier.phone || 'Non renseigné')}
        </p>
        <p style="margin:6px 0">
          Latitude : ${location.latitude.toFixed(6)}
        </p>
        <p style="margin:6px 0">
          Longitude : ${location.longitude.toFixed(6)}
        </p>
        <p style="margin:6px 0">
          Précision : ${location.accuracy ?? 'Inconnue'} m
        </p>
        <small>Dernière position : ${escapeHtml(date)}</small>
      </div>
    `)

    markersLayer.addLayer(marker)
  }

  if (!hasCenteredMap && locations.value.length > 0) {
    const first = locations.value[0]

    map.setView([first.latitude, first.longitude], 13)
    hasCenteredMap = true
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }

    return entities[character]
  })
}

onMounted(async () => {
  try {
    const L = await import('leaflet')
    await import('leaflet/dist/leaflet.css')

    leaflet = L

    if (!mapElement.value) return

    map = L.map(mapElement.value).setView([3.848, 11.502], 6)

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map)

    markersLayer = L.layerGroup().addTo(map)

   await loadLocations()

await nextTick()

map?.invalidateSize()

refreshTimer = setInterval(loadLocations, 30000)
  } catch (err) {
    console.error('Erreur initialisation carte:', err)
    error.value = 'Impossible d’initialiser la carte.'
    loading.value = false
  }
})

onBeforeUnmount(() => {
  if (refreshTimer) clearInterval(refreshTimer)

  map?.remove()
  map = null
  markersLayer = null
})
</script>

<template>
  <section class="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-bold text-slate-900">
          Positions des livreurs
        </h2>
        <p class="text-sm text-slate-500">
          Suivi GPS en temps réel
        </p>
      </div>

      <div class="flex items-center gap-2 text-sm">
        <span class="h-2.5 w-2.5 rounded-full bg-green-500"></span>
        {{ locations.length }} livreur(s) localisé(s)
      </div>
    </div>

    <div
      v-if="error"
      class="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700"
    >
      {{ error }}
    </div>

    <div
      v-if="loading"
      class="flex h-[420px] items-center justify-center rounded-lg bg-slate-50 text-slate-500"
    >
      Chargement de la carte...
    </div>

    <div
      v-show="!loading"
      ref="mapElement"
      class="h-[420px] w-full rounded-lg"
    ></div>

    <p
      v-if="!loading && locations.length === 0 && !error"
      class="mt-3 text-sm text-slate-500"
    >
      Aucun livreur n'a encore transmis sa position GPS.
    </p>

    <p class="mt-3 text-xs text-slate-400">
      Actualisation automatique toutes les 30 secondes.
      Données cartographiques © OpenStreetMap.
    </p>
  </section>
</template>

<style>
.courier-marker-container {
  background: transparent;
  border: none;
}

.courier-marker-dot {
  width: 20px;
  height: 20px;
  margin: 4px;
  border: 3px solid white;
  border-radius: 50%;
  background: #f97316;
  box-shadow: 0 2px 8px rgb(0 0 0 / 35%);
}
</style>
