import React, { useState, useMemo, useEffect } from 'react';
import { Perimeter, Nursery, SatisfactionStatus } from '../types';
import SatisfactionModal from './SatisfactionModal';
import { CheckCircleIcon, XCircleIcon, ZapIcon } from './icons';
import { calculateDistance } from '../services/distanceService';
import { provinceCoordinates } from '../data/provinces';

// FIX: Define PerimetersDashboardProps interface to resolve implicit any type error for props.
interface PerimetersDashboardProps {
  perimeters: Perimeter[];
  nurseries: Nursery[];
  onUpdate: (
    perimeterUpdates: { id: string; satisfied: number; assigned: { nurseryId: string; quantity: number; }[] }[],
    nurseryUpdates: { id: string; newStock: number }[]
  ) => void;
  onGenerateScenario: (selectedPerimeters: Perimeter[]) => void;
}

// --- AvailableStock Component ---
interface AvailableStockProps {
  selectedPerimeters: Perimeter[];
  nurseries: Nursery[];
}
type NurseryForDisplay = Nursery & { distance: number | null; isLocal: boolean; };

const AvailableStock: React.FC<AvailableStockProps> = ({ selectedPerimeters, nurseries }) => {
  const [selectedSpecies, setSelectedSpecies] = useState<string>('');

  const { speciesWithDemand, nurseriesBySpecies } = useMemo(() => {
    // 1. Get species from selected perimeters
    const speciesDemand = new Map<string, number>();
    selectedPerimeters.forEach(p => {
        const needed = p.demand - p.satisfied;
        if (needed > 0) {
            speciesDemand.set(p.species, (speciesDemand.get(p.species) || 0) + needed);
        }
    });

    // 2. Calculate perimeters centroid
    const { latSum, lonSum, count } = selectedPerimeters.reduce(
        (acc, p) => {
            const pLat = p.latitude ?? provinceCoordinates[p.dpanef]?.latitude;
            const pLon = p.longitude ?? provinceCoordinates[p.dpanef]?.longitude;
            if (pLat && pLon) {
                acc.latSum += pLat;
                acc.lonSum += pLon;
                acc.count++;
            }
            return acc;
        },
        { latSum: 0, lonSum: 0, count: 0 }
    );
    const centroid = count > 0 ? { lat: latSum / count, lon: lonSum / count } : null;
    
    // 3. Group and sort nurseries
    const perimeterDranefs = new Set(selectedPerimeters.map(p => p.dranef));
    const groupedBySpecies = new Map<string, NurseryForDisplay[]>();

    nurseries.forEach(n => {
        if (n.currentStock > 0 && speciesDemand.has(n.species)) {
            const nLat = n.latitude ?? provinceCoordinates[n.province]?.latitude;
            const nLon = n.longitude ?? provinceCoordinates[n.province]?.longitude;
            const distance = centroid && nLat && nLon ? calculateDistance(centroid.lat, centroid.lon, nLat, nLon) : null;
            const isLocal = perimeterDranefs.has(n.dranef);
            
            const nurseryForDisplay = { ...n, distance, isLocal };

            if (!groupedBySpecies.has(n.species)) {
                groupedBySpecies.set(n.species, []);
            }
            groupedBySpecies.get(n.species)!.push(nurseryForDisplay);
        }
    });
    
    groupedBySpecies.forEach((nurseryList) => {
        nurseryList.sort((a, b) => {
            if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1;
            if (a.distance !== null && b.distance !== null) return a.distance - b.distance;
            if (a.distance !== null) return -1;
            if (b.distance !== null) return 1;
            return b.currentStock - a.currentStock;
        });
    });

    return { 
      speciesWithDemand: Array.from(speciesDemand.keys()).sort(),
      nurseriesBySpecies: groupedBySpecies
    };
  }, [selectedPerimeters, nurseries]);
  
  useEffect(() => {
    if (speciesWithDemand.length > 0 && !speciesWithDemand.includes(selectedSpecies)) {
      setSelectedSpecies(speciesWithDemand[0]);
    }
    if(speciesWithDemand.length === 0) {
        setSelectedSpecies('');
    }
  }, [speciesWithDemand, selectedSpecies]);

  const displayedNurseries = nurseriesBySpecies.get(selectedSpecies) || [];

  return (
    <div className="bg-white p-6 rounded-lg shadow-lg mb-6">
      <div className="flex flex-wrap items-center mb-2">
        <h2 className="text-xl font-bold text-gray-800 mr-4">1. Stock Disponible</h2>
        <div className="flex items-center space-x-2 flex-wrap">
            <span className="font-semibold text-gray-700">Espèce:</span>
            {speciesWithDemand.map(species => (
              <button 
                key={species} 
                onClick={() => setSelectedSpecies(species)}
                className={`px-4 py-1 my-1 rounded-full text-sm font-medium transition ${selectedSpecies === species ? 'bg-green-700 text-white shadow' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}`}
              >
                {species}
              </button>
            ))}
        </div>
      </div>
      <p className="text-sm text-gray-600 mb-6">En sélectionnant le(s) périmètre(s), les lots de stock de l'espèce concernée s'affichent dans la partie supérieure de l'écran. Ils sont présentés par pépinière, numéro de marché, type de stock et année de livraison.</p>

      {displayedNurseries.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {displayedNurseries.map(n => (
            <div key={n.id} className="rounded-lg shadow-md overflow-hidden bg-gray-100 flex flex-col">
              <div className="bg-slate-800 text-white font-bold p-3 text-center text-lg">
                {n.name}
              </div>
              <div className="bg-yellow-400 text-slate-900 text-sm font-semibold p-2 text-center">
                Distance : {n.distance !== null ? `${Math.round(n.distance)} km` : 'Inconnue'}
              </div>
              <div className="p-4 flex-grow flex flex-col items-center justify-center relative">
                <div className="absolute top-2 right-2 bg-slate-600 text-white text-xs px-2 py-1 rounded-full">{n.contractRef}</div>
                <div className="bg-white rounded-md p-4 w-full text-center shadow-inner mt-4">
                  <p className="text-gray-500 text-sm">Réf. {n.contractRef}</p>
                  <p className="text-3xl font-bold text-gray-800 my-1">{n.currentStock.toLocaleString()}</p>
                  <p className="text-gray-600">plants</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8 text-gray-500 bg-gray-50 rounded-lg">
          {selectedSpecies ? 
            <p>Aucun stock disponible pour l'espèce "{selectedSpecies}" dans les pépinières.</p> :
            <p>Sélectionnez un ou plusieurs périmètres pour voir les stocks disponibles.</p>
          }
        </div>
      )}
    </div>
  );
};
// --- End AvailableStock Component ---

const getStatusBadge = (status: SatisfactionStatus) => {
    switch (status) {
        case 'Satisfait':
            return <span className="flex items-center text-xs font-medium mr-2 px-2.5 py-0.5 rounded-full bg-green-100 text-green-800"><CheckCircleIcon className="w-3 h-3 mr-1"/>{status}</span>;
        case 'Non Satisfait':
            return <span className="flex items-center text-xs font-medium mr-2 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800"><XCircleIcon className="w-3 h-3 mr-1"/>{status}</span>;
    }
};

const PerimetersDashboard: React.FC<PerimetersDashboardProps> = ({ perimeters, nurseries, onUpdate, onGenerateScenario }) => {
  const [selectedPerimeterIds, setSelectedPerimeterIds] = useState<Set<string>>(new Set());
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [filterDranef, setFilterDranef] = useState('all');
  const [filterDpanef, setFilterDpanef] = useState('all');
  const [filterSpecies, setFilterSpecies] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  const selectedPerimeters = useMemo(() => perimeters.filter(p => selectedPerimeterIds.has(p.id)), [perimeters, selectedPerimeterIds]);

  const dranefOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.map(p => p.dranef)))], [perimeters]);
  const dpanefOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.filter(p => filterDranef === 'all' || p.dranef === filterDranef).map(p => p.dpanef)))], [perimeters, filterDranef]);
  const speciesOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.map(p => p.species)))], [perimeters]);
  const statusOptions: ('all' | SatisfactionStatus)[] = ['all', 'Non Satisfait', 'Satisfait'];


  const filteredPerimeters = useMemo(() => {
    return perimeters.filter(p => 
      (filterDranef === 'all' || p.dranef === filterDranef) &&
      (filterDpanef === 'all' || p.dpanef === filterDpanef) &&
      (filterSpecies === 'all' || p.species === filterSpecies) &&
      (filterStatus === 'all' || p.status === filterStatus)
    );
  }, [perimeters, filterDranef, filterDpanef, filterSpecies, filterStatus]);

  const handleSelect = (id: string) => {
    setSelectedPerimeterIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedPerimeterIds(new Set(filteredPerimeters.map(p => p.id)));
    } else {
      setSelectedPerimeterIds(new Set());
    }
  };
  
  const handleGenerateScenario = () => {
    if (selectedPerimeters.length > 0) {
      onGenerateScenario(selectedPerimeters);
    }
  };

  return (
    <div>
      {selectedPerimeterIds.size > 0 && <AvailableStock selectedPerimeters={selectedPerimeters} nurseries={nurseries} />}

      <div className="bg-white p-6 rounded-lg shadow-lg">
        <h2 className="text-xl font-bold text-gray-800 mb-4">2. Sélectionner les Besoins & Réserver</h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 p-4 bg-gray-50 rounded-lg">
          <select value={filterDranef} onChange={e => { setFilterDranef(e.target.value); setFilterDpanef('all'); }} className="p-2 border rounded-md">
            <option value="all">Toutes les DRANEF</option>
            {dranefOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select value={filterDpanef} onChange={e => setFilterDpanef(e.target.value)} className="p-2 border rounded-md">
            <option value="all">Toutes les DPANEF</option>
            {dpanefOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select value={filterSpecies} onChange={e => setFilterSpecies(e.target.value)} className="p-2 border rounded-md">
            <option value="all">Toutes les Espèces</option>
            {speciesOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="p-2 border rounded-md">
            {statusOptions.map(o => <option key={o} value={o}>{o === 'all' ? 'Tous les statuts' : o}</option>)}
          </select>
        </div>

        <div className="flex justify-between items-center mb-4">
          <span className="text-gray-600">{selectedPerimeterIds.size} périmètre(s) sélectionné(s)</span>
          <div className="flex space-x-2">
            <button
              onClick={handleGenerateScenario}
              disabled={selectedPerimeterIds.size === 0}
              className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-md font-semibold disabled:bg-gray-400 disabled:cursor-not-allowed hover:bg-blue-700 transition"
              title="Générer un scénario d'attribution automatique et le visualiser dans le rapport"
            >
              <ZapIcon className="h-5 w-5 mr-2" />
              Générer Scénario
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              disabled={selectedPerimeterIds.size === 0}
              className="px-4 py-2 bg-green-600 text-white rounded-md font-semibold disabled:bg-gray-400 disabled:cursor-not-allowed hover:bg-green-700 transition"
            >
              Attribuer des Plants
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-gray-500">
            <thead className="text-xs text-gray-700 uppercase bg-gray-100">
              <tr>
                <th scope="col" className="p-4"><input type="checkbox" onChange={handleSelectAll} checked={filteredPerimeters.length > 0 && selectedPerimeterIds.size === filteredPerimeters.length} /></th>
                <th scope="col" className="px-6 py-3">DRANEF / DPANEF</th>
                <th scope="col" className="px-6 py-3">Nom du Périmètre</th>
                <th scope="col" className="px-6 py-3">Espèce</th>
                <th scope="col" className="px-6 py-3 text-right">Demande</th>
                <th scope="col" className="px-6 py-3 text-right">Satisfait</th>
                <th scope="col" className="px-6 py-3 text-center">Progression</th>
                <th scope="col" className="px-6 py-3">Statut</th>
              </tr>
            </thead>
            <tbody>
              {filteredPerimeters.map(p => {
                const progress = p.demand > 0 ? (p.satisfied / p.demand) * 100 : 100;
                return (
                <tr key={p.id} className="bg-white border-b hover:bg-gray-50">
                  <td className="w-4 p-4"><input type="checkbox" checked={selectedPerimeterIds.has(p.id)} onChange={() => handleSelect(p.id)} /></td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-gray-900">{p.dranef}</div>
                    <div className="text-gray-500">{p.dpanef}</div>
                  </td>
                  <td className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">{p.name}</td>
                  <td className="px-6 py-4">{p.species}</td>
                  <td className="px-6 py-4 text-right font-mono">{p.demand.toLocaleString()}</td>
                  <td className="px-6 py-4 text-right font-mono">{p.satisfied.toLocaleString()}</td>
                  <td className="px-6 py-4">
                      <div className="w-full bg-gray-200 rounded-full h-2.5">
                          <div className="bg-green-600 h-2.5 rounded-full" style={{ width: `${progress}%` }}></div>
                      </div>
                  </td>
                  <td className="px-6 py-4">{getStatusBadge(p.status)}</td>
                </tr>
              )})}
            </tbody>
          </table>
          {filteredPerimeters.length === 0 && <p className="text-center text-gray-500 py-8">Aucun périmètre ne correspond aux filtres actuels.</p>}
        </div>
        {isModalOpen && (
          <SatisfactionModal
            perimeters={selectedPerimeters}
            nurseries={nurseries}
            onClose={() => {setIsModalOpen(false); setSelectedPerimeterIds(new Set())}}
            onConfirm={onUpdate}
          />
        )}
      </div>
    </div>
  );
};

export default PerimetersDashboard;