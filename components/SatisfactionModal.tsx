import React, { useState, useMemo, useEffect } from 'react';
import { Perimeter, Nursery } from '../types';
import { ChevronDownIcon, ChevronUpIcon, ZapIcon } from './icons';
import { calculateDistance } from '../services/distanceService';
import { provinceCoordinates } from '../data/provinces';

interface SatisfactionModalProps {
  perimeters: Perimeter[];
  nurseries: Nursery[];
  onClose: () => void;
  onConfirm: (
    perimeterUpdates: { id: string; satisfied: number; assigned: {nurseryId: string; quantity: number}[] }[],
    nurseryUpdates: { id: string; newStock: number }[]
  ) => void;
}

type NurseryForModal = Nursery & { distance: number | null; isLocal: boolean };

const SatisfactionModal: React.FC<SatisfactionModalProps> = ({ perimeters, nurseries, onClose, onConfirm }) => {
  const [assignments, setAssignments] = useState<Record<string, number>>({});
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  
  const { totalDemand, remainingDemand } = useMemo(() => {
    // FIX: Explicitly type the 'sum' accumulator as a number to prevent type errors in arithmetic operations.
    const total = perimeters.reduce((sum: number, p) => sum + (p.demand - p.satisfied), 0);
    const assigned = Object.values(assignments).reduce((sum: number, q) => sum + (Number(q) || 0), 0);
    return { totalDemand: total, remainingDemand: total - assigned };
  }, [perimeters, assignments]);

  const nurseriesBySpecies = useMemo(() => {
    // 1. Get unique species and their total demand from selected perimeters.
    const speciesDemand = new Map<string, number>();
    perimeters.forEach(p => {
        const needed = p.demand - p.satisfied;
        if (needed > 0) {
            const species = p.species.trim().toLowerCase();
            speciesDemand.set(species, (speciesDemand.get(species) || 0) + needed);
        }
    });

    if (speciesDemand.size === 0) {
        return new Map();
    }

    // 2. Calculate perimeters centroid for distance calculation
    const { latSum, lonSum, count } = perimeters.reduce(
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

    // 3. Filter, enrich, and sort all relevant nurseries
    const perimeterDranefs = new Set(perimeters.map(p => p.dranef));
    const allRelevantNurseries = nurseries
        .filter(n => n.currentStock > 0 && n.species && speciesDemand.has(n.species.trim().toLowerCase()))
        .map((n): NurseryForModal => {
            const nLat = n.latitude ?? provinceCoordinates[n.province]?.latitude;
            const nLon = n.longitude ?? provinceCoordinates[n.province]?.longitude;
            return {
              ...n,
              distance: centroid && nLat && nLon ? calculateDistance(centroid.lat, centroid.lon, nLat, nLon) : null,
              isLocal: perimeterDranefs.has(n.dranef)
            }
        })
        .sort((a, b) => {
            if (a.isLocal !== b.isLocal) return a.isLocal ? -1 : 1; // local first
            if (a.distance !== null && b.distance !== null) return a.distance - b.distance; // then by distance
            if (a.distance !== null) return -1;
            if (b.distance !== null) return 1;
            return b.currentStock - a.currentStock; // fallback to stock
        });

    // 4. Group by species
    const grouped = new Map<string, NurseryForModal[]>();
    allRelevantNurseries.forEach(n => {
        const species = n.species.trim().toLowerCase();
        if (!grouped.has(species)) {
            grouped.set(species, []);
        }
        grouped.get(species)!.push(n);
    });
    
    // 5. Create final data structure with metadata
    const result = new Map<string, {
        demand: number;
        nurseries: NurseryForModal[];
        totalStock: number;
    }>();

    for (const [species, demand] of speciesDemand.entries()) {
        const speciesNurseries = grouped.get(species) || [];
        const totalStock = speciesNurseries.reduce((sum, n) => sum + n.currentStock, 0);
        result.set(species, {
            demand,
            nurseries: speciesNurseries,
            totalStock
        });
    }

    // Sort the species map by demand descending
    const sortedResult = new Map([...result.entries()].sort((a, b) => b[1].demand - a[1].demand));

    return sortedResult;
  }, [perimeters, nurseries]);
  
  // Effect to initialize open sections when data changes
  useEffect(() => {
    const initialOpenState: Record<string, boolean> = {};
    for (const species of nurseriesBySpecies.keys()) {
        // Keep existing state if available, otherwise default to true
        initialOpenState[species] = openSections[species] ?? true;
    }
    setOpenSections(initialOpenState);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nurseriesBySpecies]);

  const toggleSection = (species: string) => {
    setOpenSections(prev => ({...prev, [species]: !prev[species]}));
  };

  const handleAssignmentChange = (nurseryId: string, value: string) => {
    const nursery = nurseries.find(n => n.id === nurseryId);
    if (!nursery) return;

    let quantity = parseInt(value, 10);
    if (isNaN(quantity)) quantity = 0;

    const currentAssignment = assignments[nurseryId] || 0;
    quantity = Math.max(0, Math.min(quantity, nursery.currentStock, remainingDemand + currentAssignment));
    
    setAssignments(prev => ({ ...prev, [nurseryId]: quantity }));
  };
  
  const handleAutoAssign = (nurseryId: string) => {
    const nursery = nurseries.find(n => n.id === nurseryId);
    if (!nursery) return;

    const currentAssignmentForThisNursery = assignments[nurseryId] || 0;
    const assignableDemand = remainingDemand + currentAssignmentForThisNursery;
    
    const quantityToAssign = Math.max(0, Math.min(nursery.currentStock, assignableDemand));
    
    setAssignments(prev => ({
      ...prev,
      [nurseryId]: quantityToAssign
    }));
  };

  const handleConfirm = () => {
    // 1. Calculate the total pool of plants the user is willing to assign, grouped by species.
    const availablePoolBySpecies = new Map<string, number>();
    Object.entries(assignments).forEach(([nurseryId, quantity]) => {
        const nursery = nurseries.find(n => n.id === nurseryId);
        if (nursery && Number(quantity) > 0) {
            const species = nursery.species.trim().toLowerCase();
            availablePoolBySpecies.set(species, (availablePoolBySpecies.get(species) || 0) + Number(quantity));
        }
    });

    if (availablePoolBySpecies.size === 0) {
        onClose();
        return;
    }

    // 2. Identify which perimeters can be fully satisfied from this pool.
    // Sort perimeters by remaining need (ascending) to maximize the number of satisfied perimeters.
    const sortedPerimeters = [...perimeters]
        .map(p => ({ ...p, stillNeeds: p.demand - p.satisfied }))
        .filter(p => p.stillNeeds > 0)
        .sort((a, b) => a.stillNeeds - b.stillNeeds);
    
    const perimetersToSatisfy: (Perimeter & { stillNeeds: number })[] = [];

    for (const p of sortedPerimeters) {
        const species = p.species.trim().toLowerCase();
        const available = availablePoolBySpecies.get(species) || 0;
        if (p.stillNeeds <= available) {
            perimetersToSatisfy.push(p);
            availablePoolBySpecies.set(species, available - p.stillNeeds);
        }
    }
    
    if (perimetersToSatisfy.length === 0) {
        onClose(); // Nothing could be fully satisfied
        return;
    }

    // 3. Generate updates for the perimeters that will be satisfied.
    const perimeterUpdates: { id: string; satisfied: number; assigned: {nurseryId: string; quantity: number}[]}[] = [];
    const nurseryUpdates: { id: string; newStock: number }[] = [];
    
    const tempAssignments = { ...assignments };
    const nurseryStockChanges = new Map<string, number>(); // <nurseryId, quantity_taken>
    
    for (const p of perimetersToSatisfy) {
        let needed = p.stillNeeds;
        const pUpdate: { id: string; satisfied: number; assigned: {nurseryId: string; quantity: number}[]} = {
            id: p.id,
            satisfied: needed,
            assigned: []
        };

        // Find relevant nurseries from user's selection and sort them by priority for this perimeter
        const relevantNurseries = Object.keys(tempAssignments)
            .map(id => nurseries.find(n => n.id === id)!)
            .filter(n => n && n.species.trim().toLowerCase() === p.species.trim().toLowerCase() && Number(tempAssignments[n.id]) > 0)
            .sort((a, b) => {
                const aIsLocal = a.dranef === p.dranef;
                const bIsLocal = b.dranef === p.dranef;
                if (aIsLocal !== bIsLocal) return aIsLocal ? -1 : 1;
                
                const pLat = p.latitude ?? provinceCoordinates[p.dpanef]?.latitude;
                const pLon = p.longitude ?? provinceCoordinates[p.dpanef]?.longitude;
                const distA = calculateDistance(pLat, pLon, a.latitude, a.longitude);
                const distB = calculateDistance(pLat, pLon, b.latitude, b.longitude);

                if (distA !== null && distB !== null) return distA - distB;
                return 0;
            });

        // Take plants from the sorted nurseries
        for (const n of relevantNurseries) {
            if (needed <= 0) break;
            
            const availableFromNursery = Number(tempAssignments[n.id]) || 0;
            const take = Math.min(needed, availableFromNursery);
            
            if (take > 0) {
                pUpdate.assigned.push({ nurseryId: n.id, quantity: take });
                needed -= take;
                tempAssignments[n.id] = (Number(tempAssignments[n.id]) || 0) - take;
                nurseryStockChanges.set(n.id, (nurseryStockChanges.get(n.id) || 0) + take);
            }
        }
        perimeterUpdates.push(pUpdate);
    }

    // 4. Finalize nursery stock updates
    for (const [nurseryId, quantityTaken] of nurseryStockChanges.entries()) {
        const nursery = nurseries.find(n => n.id === nurseryId)!;
        nurseryUpdates.push({
            id: nurseryId,
            newStock: nursery.currentStock - quantityTaken
        });
    }
    
    onConfirm(perimeterUpdates, nurseryUpdates);
    onClose();
  };


  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">
      <div className="bg-white rounded-lg shadow-2xl p-6 w-full max-w-5xl max-h-[90vh] flex flex-col">
        <h2 className="text-2xl font-bold text-gray-800 mb-4">Attribuer des Plants</h2>
        <div className="flex justify-between bg-green-50 p-4 rounded-lg mb-4 text-green-800">
            <div><strong>Périmètres:</strong> {perimeters.length}</div>
            <div><strong>Demande totale:</strong> <span className="font-mono">{totalDemand.toLocaleString()}</span></div>
            <div className={remainingDemand < 0 ? 'text-red-600 font-bold' : ''}><strong>Besoin restant:</strong> <span className="font-mono">{remainingDemand.toLocaleString()}</span></div>
        </div>

        <div className="overflow-y-auto flex-grow pr-2">
            {Array.from(nurseriesBySpecies.entries()).map(([species, data]) => {
                const assignedForSpecies = data.nurseries.reduce((sum, n) => sum + (Number(assignments[n.id]) || 0), 0);
                const progress = data.demand > 0 ? Math.min(100, (assignedForSpecies / data.demand) * 100) : 0;
                const capitalizedSpecies = species.charAt(0).toUpperCase() + species.slice(1);

                return (
                    <div key={species} className="mb-4">
                        <button onClick={() => toggleSection(species)} className="w-full flex justify-between items-center text-left p-3 bg-gray-100 rounded-t-md hover:bg-gray-200 transition">
                            <div className="flex-grow">
                                <span className="text-xl font-bold text-gray-800">{capitalizedSpecies}</span>
                                <div className="text-xs font-normal text-gray-600 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-1 mt-2">
                                    <span>Besoin: <span className="font-mono font-semibold">{data.demand.toLocaleString()}</span></span>
                                    <span>Stock Total: <span className="font-mono font-semibold">{data.totalStock.toLocaleString()}</span></span>
                                    <span className="col-span-2 sm:col-span-1">Assigné: <span className="font-mono font-semibold">{assignedForSpecies.toLocaleString()}</span></span>
                                </div>
                                <div className="w-full bg-gray-300 rounded-full h-1.5 mt-2">
                                    <div className="bg-green-600 h-1.5 rounded-full" style={{ width: `${progress}%` }}></div>
                                </div>
                            </div>
                            {openSections[species] ? <ChevronUpIcon className="h-6 w-6 flex-shrink-0 ml-4"/> : <ChevronDownIcon className="h-6 w-6 flex-shrink-0 ml-4"/>}
                        </button>
                        {openSections[species] && (
                            <div className="border border-t-0 rounded-b-md p-4">
                                {data.nurseries.length > 0 ? data.nurseries.map(n => (
                                    <div key={n.id} className="grid grid-cols-1 md:grid-cols-5 gap-4 items-center mb-3 py-2 border-b last:border-b-0">
                                        <div className="md:col-span-2">
                                            <p className="font-semibold text-gray-800 flex items-center">
                                                {n.name}
                                                {n.isLocal && <span className="ml-2 text-xs font-medium mr-2 px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">Local</span>}
                                            </p>
                                            <p className="text-sm text-gray-500">
                                                {n.dranef}
                                                {n.distance !== null && ` (à ~${Math.round(n.distance)} km)`}
                                                {' - '}Réf: {n.contractRef}
                                            </p>
                                        </div>
                                        <div className="text-sm text-gray-600">
                                            Disponible: <span className="font-mono font-semibold">{n.currentStock.toLocaleString()}</span>
                                        </div>
                                        <div className="md:col-span-2 flex items-center space-x-2">
                                            <input
                                                type="number"
                                                value={assignments[n.id] || ''}
                                                onChange={e => handleAssignmentChange(n.id, e.target.value)}
                                                className="w-full p-2 border rounded-md"
                                                placeholder="Quantité"
                                                max={n.currentStock}
                                                min="0"
                                            />
                                            <button
                                                onClick={() => handleAutoAssign(n.id)}
                                                className="px-3 py-2 bg-blue-500 text-white rounded-md text-sm font-semibold hover:bg-blue-600 disabled:bg-gray-400 flex-shrink-0 flex items-center"
                                                disabled={n.currentStock === 0}
                                                title="Attribuer le maximum possible de cette pépinière"
                                            >
                                                <ZapIcon className="h-4 w-4 sm:mr-1" />
                                                <span className="hidden sm:inline">Max</span>
                                            </button>
                                        </div>
                                    </div>
                                )) : <p className="text-gray-500 italic">Aucune pépinière compatible disponible pour cette espèce.</p>}
                            </div>
                        )}
                    </div>
                );
            })}
            {nurseriesBySpecies.size === 0 && <p className="text-gray-500 italic text-center py-8">Aucune pépinière compatible trouvée pour les espèces et les stocks requis.</p>}
        </div>

        <div className="mt-6 flex justify-end space-x-4">
          <button onClick={onClose} className="px-4 py-2 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300">Annuler</button>
          <button onClick={handleConfirm} disabled={remainingDemand < 0 || Object.values(assignments).every(q => q === 0 || q === undefined)} className="px-4 py-2 bg-green-600 text-white rounded-md font-semibold disabled:bg-gray-400 hover:bg-green-700">Confirmer l'Attribution</button>
        </div>
      </div>
    </div>
  );
};

export default SatisfactionModal;