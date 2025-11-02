import React, { useState, useMemo } from 'react';
import { Perimeter } from '../types';
import { BarChartIcon, CheckCircleIcon, ChartPieIcon, ClipboardListIcon } from './icons';

type GroupableField = 'dranef' | 'dpanef' | 'species';

const fieldNames: Record<GroupableField, string> = {
  dranef: 'DRANEF',
  dpanef: 'DPANEF',
  species: 'Espèce',
};

interface AggregatedData {
  totalDemand: number;
  totalSatisfied: number;
  perimeterCount: number;
}

const StatCard: React.FC<{ icon: React.ReactNode; title: string; value: string; colors: string }> = ({ icon, title, value, colors }) => {
    const baseColor = colors.split('-')[1]; // e.g., 'blue' from 'bg-blue-100'
    return (
        <div className={`p-4 rounded-lg shadow flex items-center ${colors}`}>
            <div className={`text-white rounded-full p-3 bg-${baseColor}-500`}>
                {icon}
            </div>
            <div className="ml-4">
                <p className={`text-sm font-medium text-${baseColor}-700`}>{title}</p>
                <p className={`text-2xl font-bold text-${baseColor}-900`}>{value}</p>
            </div>
        </div>
    );
};


const SatisfactionRateDashboard: React.FC<{ perimeters: Perimeter[] }> = ({ perimeters }) => {
  const [filterDranef, setFilterDranef] = useState('all');
  const [filterDpanef, setFilterDpanef] = useState('all');
  const [filterSpecies, setFilterSpecies] = useState('all');
  const [groupBy, setGroupBy] = useState<GroupableField>('dranef');

  const dranefOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.map(p => p.dranef)))], [perimeters]);
  const dpanefOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.filter(p => filterDranef === 'all' || p.dranef === filterDranef).map(p => p.dpanef)))], [perimeters, filterDranef]);
  const speciesOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.map(p => p.species)))], [perimeters]);

  const filteredPerimeters = useMemo(() => {
    return perimeters.filter(p =>
      (filterDranef === 'all' || p.dranef === filterDranef) &&
      (filterDpanef === 'all' || p.dpanef === filterDpanef) &&
      (filterSpecies === 'all' || p.species === filterSpecies)
    );
  }, [perimeters, filterDranef, filterDpanef, filterSpecies]);

  const aggregatedData = useMemo(() => {
    const data = new Map<string, AggregatedData>();
    for (const p of filteredPerimeters) {
      const key = p[groupBy];
      if (!data.has(key)) {
        data.set(key, { totalDemand: 0, totalSatisfied: 0, perimeterCount: 0 });
      }
      const entry = data.get(key)!;
      entry.totalDemand += p.demand;
      entry.totalSatisfied += p.satisfied;
      entry.perimeterCount += 1;
    }

    return new Map([...data.entries()].sort());
  }, [filteredPerimeters, groupBy]);
  
  const totals = useMemo(() => {
      let totalDemand = 0;
      let totalSatisfied = 0;
      let perimeterCount = 0;
      // Note: We iterate over filteredPerimeters to get an accurate total based on filters, not grouped data.
      for(const p of filteredPerimeters){
          totalDemand += p.demand;
          totalSatisfied += p.satisfied;
      }
      perimeterCount = filteredPerimeters.length;
      const satisfactionRate = totalDemand > 0 ? (totalSatisfied / totalDemand) * 100 : 0;
      return { totalDemand, totalSatisfied, perimeterCount, satisfactionRate };
  }, [filteredPerimeters]);

  if (perimeters.length === 0) {
      return (
          <div className="bg-white p-6 rounded-lg shadow-lg text-center text-gray-500">
              <h2 className="text-2xl font-bold text-gray-800 mb-4">Taux de Satisfaction</h2>
              <p>Aucune donnée à afficher. Veuillez commencer par importer un fichier.</p>
          </div>
      );
  }

  return (
    <div className="bg-white p-6 rounded-lg shadow-lg space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">Taux de Satisfaction</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard 
            icon={<BarChartIcon className="h-6 w-6" />}
            title="Demande Totale"
            value={totals.totalDemand.toLocaleString()}
            colors="bg-blue-100"
        />
        <StatCard 
            icon={<CheckCircleIcon className="h-6 w-6" />}
            title="Total Satisfait"
            value={totals.totalSatisfied.toLocaleString()}
            colors="bg-green-100"
        />
        <StatCard 
            icon={<ChartPieIcon className="h-6 w-6" />}
            title="Taux de Satisfaction"
            value={`${totals.satisfactionRate.toFixed(1)}%`}
            colors="bg-yellow-100"
        />
        <StatCard 
            icon={<ClipboardListIcon className="h-6 w-6" />}
            title="Nb. de Périmètres"
            value={totals.perimeterCount.toLocaleString()}
            colors="bg-purple-100"
        />
      </div>

      <div className="p-4 bg-gray-50 rounded-lg">
        <h3 className="font-semibold text-lg mb-3 text-gray-700">Filtres et Groupement</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <select value={filterDranef} onChange={e => { setFilterDranef(e.target.value); setFilterDpanef('all'); }} className="p-2 border rounded-md bg-white">
            <option value="all">Toutes les DRANEF</option>
            {dranefOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select value={filterDpanef} onChange={e => setFilterDpanef(e.target.value)} className="p-2 border rounded-md bg-white">
            <option value="all">Toutes les DPANEF</option>
            {dpanefOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select value={filterSpecies} onChange={e => setFilterSpecies(e.target.value)} className="p-2 border rounded-md bg-white">
            <option value="all">Toutes les Espèces</option>
            {speciesOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
          </select>
          <select value={groupBy} onChange={e => setGroupBy(e.target.value as GroupableField)} className="p-2 border rounded-md bg-white">
             <option disabled>Regrouper par...</option>
            {Object.entries(fieldNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-gray-500">
          <thead className="text-xs text-gray-700 uppercase bg-gray-100">
            <tr>
              <th className="px-6 py-3">{fieldNames[groupBy]}</th>
              <th className="px-6 py-3 text-right">Demande Totale</th>
              <th className="px-6 py-3 text-right">Total Satisfait</th>
              <th className="px-6 py-3 text-right">Nb. Périmètres</th>
              <th className="px-6 py-3 text-center">Taux de Satisfaction</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(aggregatedData.entries()).map(([key, data]) => {
              const rate = data.totalDemand > 0 ? (data.totalSatisfied / data.totalDemand) * 100 : 0;
              return (
                <tr key={key} className="bg-white border-b hover:bg-gray-50">
                  <th scope="row" className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap">{key}</th>
                  <td className="px-6 py-4 text-right font-mono">{data.totalDemand.toLocaleString()}</td>
                  <td className="px-6 py-4 text-right font-mono">{data.totalSatisfied.toLocaleString()}</td>
                  <td className="px-6 py-4 text-right font-mono">{data.perimeterCount.toLocaleString()}</td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-center">
                        <span className="mr-2 font-mono text-sm">{rate.toFixed(1)}%</span>
                        <div className="w-full bg-gray-200 rounded-full h-2.5">
                            <div className="bg-green-600 h-2.5 rounded-full" style={{ width: `${rate}%` }}></div>
                        </div>
                    </div>
                  </td>
                </tr>
              );
            })}
             {aggregatedData.size === 0 && (
                <tr>
                    <td colSpan={5} className="text-center py-8 text-gray-500">Aucun résultat pour les filtres actuels.</td>
                </tr>
            )}
          </tbody>
           <tfoot className="bg-gray-100 font-bold">
              <tr className="border-t-2 border-gray-300">
                <th scope="row" className="px-6 py-3">Total Général (Filtré)</th>
                <td className="px-6 py-3 text-right font-mono">{totals.totalDemand.toLocaleString()}</td>
                <td className="px-6 py-3 text-right font-mono">{totals.totalSatisfied.toLocaleString()}</td>
                <td className="px-6 py-3 text-right font-mono">{totals.perimeterCount.toLocaleString()}</td>
                <td className="px-6 py-3 text-center font-mono">
                    {totals.satisfactionRate.toFixed(1)}%
                </td>
              </tr>
           </tfoot>
        </table>
      </div>
    </div>
  );
};

export default SatisfactionRateDashboard;