import React, { useEffect, useRef, useState, useMemo } from 'react';
import { Nursery } from '../types';
import { provinceCoordinates } from '../data/provinces';

declare global {
  var google: any; // Make google globally available for TS
  interface Window {
    google?: any;
    initMap?: () => void;
  }
}

// Singleton promise to ensure the script is loaded only once
let googleMapsPromise: Promise<void> | null = null;

const loadGoogleMapsApi = (): Promise<void> => {
    if (!googleMapsPromise) {
        googleMapsPromise = new Promise<void>((resolve, reject) => {
            // If script is already loaded, resolve immediately
            if (window.google && window.google.maps) {
                return resolve();
            }

            // Create a callback function that will be called by the Maps API
            window.initMap = () => {
                resolve();
                // Clean up the global callback
                delete window.initMap;
            };

            const script = document.createElement('script');
            // IMPORTANT: The API key must be provided via environment variables.
            script.src = `https://maps.googleapis.com/maps/api/js?key=${process.env.API_KEY}&libraries=marker&callback=initMap`;
            script.async = true;
            script.defer = true;
            script.onerror = (error) => {
                console.error("Google Maps script failed to load.", error);
                reject(new Error("Google Maps script failed to load."));
                googleMapsPromise = null; // Allow retrying on subsequent attempts
                delete window.initMap;
            };
            document.head.appendChild(script);
        });
    }
    return googleMapsPromise;
};

interface MapDashboardProps {
  nurseries: Nursery[];
}

const MapDashboard: React.FC<MapDashboardProps> = ({ nurseries }) => {
    const mapRef = useRef<HTMLDivElement>(null);
    // FIX: Replaced google.maps.Map with any as the google namespace is not available at compile time.
    const [map, setMap] = useState<any | null>(null);
    const [isApiLoaded, setIsApiLoaded] = useState(false);
    const [apiError, setApiError] = useState<string | null>(null);
    // FIX: Replaced google.maps.marker.AdvancedMarkerElement with any.
    const markersRef = useRef<any[]>([]);
    // FIX: Replaced google.maps.InfoWindow with any.
    const infoWindowRef = useRef<any | null>(null);
    
    const [filterDranef, setFilterDranef] = useState('all');
    const dranefOptions = useMemo(() => ['all', ...Array.from(new Set(nurseries.map(n => n.dranef).sort()))], [nurseries]);

    useEffect(() => {
        let isMounted = true;
        
        loadGoogleMapsApi()
            .then(() => {
                if (isMounted) {
                    setIsApiLoaded(true);
                }
            })
            .catch(() => {
                if(isMounted) {
                    setApiError("Impossible de charger la carte. Veuillez vérifier la clé API et votre connexion internet.");
                }
            });

        return () => {
            isMounted = false;
        };
    }, []);

    useEffect(() => {
        if (isApiLoaded && mapRef.current && !map) {
            const newMap = new window.google.maps.Map(mapRef.current, {
                center: { lat: 31.7917, lng: -7.0926 }, // Morocco
                zoom: 6,
                styles: [
                    { elementType: 'geometry', stylers: [{ color: '#f5f5f5' }] },
                    { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
                    { elementType: 'labels.text.fill', stylers: [{ color: '#616161' }] },
                    { elementType: 'labels.text.stroke', stylers: [{ color: '#f5f5f5' }] },
                    { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
                    { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: '#bdbdbd' }] },
                    { featureType: 'poi', elementType: 'geometry', stylers: [{ color: '#eeeeee' }] },
                    { featureType: 'poi', elementType: 'labels.text.fill', stylers: [{ color: '#757575' }] },
                    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#e5e5e5' }] },
                    { featureType: 'poi.park', elementType: 'labels.text.fill', stylers: [{ color: '#9e9e9e' }] },
                    { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
                    { featureType: 'road.arterial', elementType: 'labels.text.fill', stylers: [{ color: '#757575' }] },
                    { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#dadada' }] },
                    { featureType: 'road.highway', elementType: 'labels.text.fill', stylers: [{ color: '#616161' }] },
                    { featureType: 'road.local', elementType: 'labels.text.fill', stylers: [{ color: '#9e9e9e' }] },
                    { featureType: 'transit.line', elementType: 'geometry', stylers: [{ color: '#e5e5e5' }] },
                    { featureType: 'transit.station', elementType: 'geometry', stylers: [{ color: '#eeeeee' }] },
                    { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#c9c9c9' }] },
                    { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: '#9e9e9e' }] },
                ],
            });
            setMap(newMap);
            infoWindowRef.current = new window.google.maps.InfoWindow();
        }
    }, [isApiLoaded, mapRef, map]);
    
    const filteredNurseries = useMemo(() => {
        return nurseries.filter(n => filterDranef === 'all' || n.dranef === filterDranef);
    }, [nurseries, filterDranef]);

    useEffect(() => {
        if (!map || !window.google) return;

        // Clear existing markers
        markersRef.current.forEach(marker => {
            marker.map = null;
        });
        markersRef.current = [];
        
        // FIX: Replaced google.maps.marker.AdvancedMarkerElement with any.
        const newMarkers: any[] = [];

        // Add province markers
        Object.entries(provinceCoordinates).forEach(([name, coords]) => {
            const provincePin = new window.google.maps.marker.PinElement({
                background: '#4285F4',
                borderColor: '#174ea6',
                glyphText: '🏢',
                scale: 0.9,
            });
            const marker = new window.google.maps.marker.AdvancedMarkerElement({
                position: coords,
                map,
                title: name,
                content: provincePin.element,
                zIndex: 1,
            });
            marker.addListener('click', () => {
                if (infoWindowRef.current) {
                    infoWindowRef.current.setContent(`<div class="p-2 font-sans"><h3 class="font-bold text-md m-0 mb-1">Province: ${name}</h3></div>`);
                    infoWindowRef.current.open({ anchor: marker, map });
                }
            });
            newMarkers.push(marker);
        });

        // Add filtered nursery markers
        filteredNurseries.forEach(nursery => {
            const lat = nursery.latitude ?? provinceCoordinates[nursery.province]?.latitude;
            const lng = nursery.longitude ?? provinceCoordinates[nursery.province]?.longitude;

            if (lat && lng) {
                const nurseryPin = new window.google.maps.marker.PinElement({
                    background: '#34A853',
                    borderColor: '#1a532e',
                    glyphText: '🌳',
                });
                const marker = new window.google.maps.marker.AdvancedMarkerElement({
                    position: { lat, lng },
                    map,
                    title: nursery.name,
                    content: nurseryPin.element,
                    zIndex: 2,
                });

                marker.addListener('click', () => {
                    const contentString = `
                        <div class="p-2 font-sans max-w-xs">
                            <h3 class="font-bold text-lg m-0 mb-2 text-green-800">${nursery.name}</h3>
                            <p class="m-0 mb-1"><strong>DRANEF:</strong> ${nursery.dranef}</p>
                            <p class="m-0 mb-1"><strong>Espèce:</strong> ${nursery.species}</p>
                            <p class="m-0"><strong>Stock Actuel:</strong> ${nursery.currentStock.toLocaleString()}</p>
                        </div>
                    `;
                    if (infoWindowRef.current) {
                        infoWindowRef.current.setContent(contentString);
                        infoWindowRef.current.open({ anchor: marker, map });
                    }
                });
                newMarkers.push(marker);
            }
        });
        markersRef.current = newMarkers;

    }, [map, filteredNurseries]);
    
    if (apiError) {
        return (
            <div className="bg-white p-6 rounded-lg shadow-lg flex justify-center items-center h-96">
                <div className="text-center text-red-600 bg-red-50 p-4 rounded-md">
                    <h3 className="font-bold text-lg mb-2">Erreur de Carte</h3>
                    <p>{apiError}</p>
                </div>
            </div>
        );
    }

    if (!isApiLoaded) {
        return (
            <div className="bg-white p-6 rounded-lg shadow-lg flex justify-center items-center h-96">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-700 mx-auto"></div>
                    <p className="mt-4 text-gray-600">Chargement de la carte...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white p-6 rounded-lg shadow-lg">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">Carte des Pépinières et Provinces</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4 p-4 bg-gray-50 rounded-lg">
                <select value={filterDranef} onChange={e => setFilterDranef(e.target.value)} className="p-2 border rounded-md bg-white shadow-sm">
                    <option value="all">Toutes les DRANEF</option>
                    {dranefOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
                </select>
            </div>
            <div ref={mapRef} className="w-full h-[65vh] rounded-lg border" />
        </div>
    );
};

export default MapDashboard;