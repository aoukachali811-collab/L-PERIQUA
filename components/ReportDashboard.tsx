import React, { useState, useMemo } from 'react';
import { Perimeter, Nursery } from '../types';
import { exportAllocationsToExcel } from '../services/exportService';
import { DownloadIcon, CheckCircleIcon, XCircleIcon } from './icons';

interface ReportDashboardProps {
  perimeters: Perimeter[];
  nurseries: Nursery[];
  isScenario?: boolean;
  onApplyScenario?: () => void;
  onCancelScenario?: () => void;
}

type GroupableField = 'dranef' | 'dpanef' | 'species' | 'status';
type ValueField = 'demand' | 'satisfied' | 'count';

const fieldNames: Record<GroupableField, string> = {
  dranef: 'DRANEF',
  dpanef: 'DPANEF',
  species: 'Espèce',
  status: 'Statut',
};

const valueFieldNames: Record<ValueField, string> = {
    demand: 'Demande',
    satisfied: 'Satisfait',
    count: 'Nombre de périmètres'
};

const ReportDashboard: React.FC<ReportDashboardProps> = ({ perimeters, nurseries, isScenario, onApplyScenario, onCancelScenario }) => {
  const [rowField, setRowField] = useState<GroupableField>('dranef');
  const [rowField2, setRowField2] = useState<GroupableField | 'none'>('dpanef');
  const [colField, setColField] = useState<GroupableField | 'none'>('status');
  const [valueField, setValueField] = useState<ValueField>('demand');
  
  const [filterDranef, setFilterDranef] = useState('all');
  const [filterSpecies, setFilterSpecies] = useState('all');
  
  const dranefOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.map(p => p.dranef)))], [perimeters]);
  const speciesOptions = useMemo(() => ['all', ...Array.from(new Set(perimeters.map(p => p.species)))], [perimeters]);


  const pivotData = useMemo(() => {
    const filteredPerimeters = perimeters.filter(p => 
        (filterDranef === 'all' || p.dranef === filterDranef) &&
        (filterSpecies === 'all' || p.species === filterSpecies)
    );
      
    if (filteredPerimeters.length === 0) {
        return { isHierarchical: false, rows: [], cols: [], data: new Map(), rowTotals: new Map(), colTotals: new Map(), grandTotal: 0 };
    }

    // FIX: Explicitly specify map function return type to correct type inference.
    const colKeys: string[] = colField === 'none' ? ['Valeur'] : [...new Set(filteredPerimeters.map((p: Perimeter): string => String(p[colField])))].sort();
    
    // --- HIERARCHICAL LOGIC ---
    if (rowField2 !== 'none') {
        const data = new Map<string, {
            rows: Map<string, Map<string, number>>,
            total: Map<string, number>
        }>();

        for (const p of filteredPerimeters) {
            const rKey1 = String(p[rowField]);
            const rKey2 = String(p[rowField2]);
            const cKey = colField === 'none' ? 'Valeur' : String(p[colField]);
            const valueToAdd = valueField === 'count' ? 1 : p[valueField];

            if (!data.has(rKey1)) data.set(rKey1, { rows: new Map(), total: new Map() });
            const group1 = data.get(rKey1)!;

            if (!group1.rows.has(rKey2)) group1.rows.set(rKey2, new Map());
            const group2 = group1.rows.get(rKey2)!;

            group2.set(cKey, (group2.get(cKey) || 0) + valueToAdd);
        }

        const colTotals = new Map<string, number>();
        let grandTotal = 0;

        for (const group1 of data.values()) {
            const group1Total = new Map<string, number>();
            for (const rowData of group1.rows.values()) {
                for (const [cKey, value] of rowData.entries()) {
                    group1Total.set(cKey, (group1Total.get(cKey) || 0) + value);
                }
            }
            group1.total = group1Total;
        }
        
        // Recalculate totals to ensure grandTotal is correct
        const allColKeys = new Set<string>();
        for (const group1 of data.values()){
            for(const key of group1.total.keys()) {
                allColKeys.add(key);
            }
        }
        
        allColKeys.forEach(cKey => {
            let total = 0;
            for(const group1 of data.values()){
                total += group1.total.get(cKey) || 0;
            }
            colTotals.set(cKey, total);
        });

        grandTotal = Array.from(colTotals.values()).reduce((a,b) => a+b, 0);

        const sortedData = new Map([...data.entries()].sort((a: [string, any], b: [string, any]) => a[0].localeCompare(b[0])));
        sortedData.forEach(group => {
            group.rows = new Map([...group.rows.entries()].sort((a: [string, any], b: [string, any]) => a[0].localeCompare(b[0])));
        });

        return { isHierarchical: true, cols: colKeys, data: sortedData, colTotals, grandTotal, rows: [], rowTotals: new Map() };
    }

    // --- FLAT LOGIC ---
    // FIX: Explicitly specify map function return type to correct type inference.
    const rowKeys: string[] = [...new Set(filteredPerimeters.map((p: Perimeter): string => String(p[rowField])))].sort();
    const data = new Map<string, Map<string, number>>();
    rowKeys.forEach(r => data.set(r, new Map<string, number>()));
    
    for (const p of filteredPerimeters) {
        const rKey = String(p[rowField]);
        const cKey = colField === 'none' ? 'Valeur' : String(p[colField]);
        const valueToAdd = valueField === 'count' ? 1 : p[valueField];
        const currentVal = data.get(rKey)!.get(cKey) || 0;
        data.get(rKey)!.set(cKey, currentVal + valueToAdd);
    }
    
    const rowTotals = new Map<string, number>();
    rowKeys.forEach(rKey => {
        let total = 0;
        colKeys.forEach(cKey => { total += data.get(rKey)?.get(cKey) || 0; });
        rowTotals.set(rKey, total);
    });

    const colTotals = new Map<string, number>();
    colKeys.forEach(cKey => {
        let total = 0;
        rowKeys.forEach(rKey => { total += data.get(rKey)?.get(cKey) || 0; });
        colTotals.set(cKey, total);
    });
    
    const grandTotal = Array.from(rowTotals.values()).reduce((a,b) => a+b, 0);

    return { isHierarchical: false, rows: rowKeys, cols: colKeys, data, rowTotals, colTotals, grandTotal };
  }, [perimeters, rowField, rowField2, colField, valueField, filterDranef, filterSpecies]);

  const handleExport = () => {
      exportAllocationsToExcel(perimeters, nurseries);
  }

  const groupableFields: GroupableField[] = ['dranef', 'dpanef', 'species', 'status'];

  return (
    <div className="bg-white p-6 rounded-lg shadow-lg space-y-6">
        {isScenario && (
            <div className="bg-blue-100 border-l-4 border-blue-500 text-blue-700 p-4 rounded-md flex justify-between items-center">
                <div>
                    <p className="font-bold">Mode Scénario</p>
                    <p>Vous visualisez un scénario d'attribution automatique. Ces changements ne sont pas encore sauvegardés.</p>
                </div>
                <div className="flex space-x-2">
                    <button onClick={onCancelScenario} className="flex items-center px-3 py-2 bg-red-500 text-white text-sm rounded-md hover:bg-red-600">
                        <XCircleIcon className="h-5 w-5 mr-1" /> Annuler
                    </button>
                    <button onClick={onApplyScenario} className="flex items-center px-3 py-2 bg-green-600 text-white text-sm rounded-md hover:bg-green-700">
                        <CheckCircleIcon className="h-5 w-5 mr-1" /> Appliquer ce Scénario
                    </button>
                </div>
            </div>
        )}
        <div className="flex justify-between items-center">
            <h2 className="text-2xl font-bold text-gray-800">Tableau Croisé Dynamique</h2>
            <button 
                onClick={handleExport}
                className="flex items-center px-4 py-2 bg-green-600 text-white rounded-md font-semibold hover:bg-green-700 transition"
            >
                <DownloadIcon className="h-5 w-5 mr-2"/>
                Exporter la Péréquation
            </button>
        </div>
        
        <div className="p-4 bg-gray-50 rounded-lg">
            <h3 className="font-semibold text-lg mb-3 text-gray-700">Configuration du Rapport</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                    <label htmlFor="rowField" className="block text-sm font-medium text-gray-600 mb-1">Lignes (Niv 1)</label>
                    <select id="rowField" value={rowField} onChange={e => {
                        const newV = e.target.value as GroupableField;
                        setRowField(newV);
                        if(rowField2 === newV) setRowField2('none');
                    }} className="w-full p-2 border rounded-md bg-white">
                        {groupableFields.map(f => <option key={f} value={f}>{fieldNames[f]}</option>)}
                    </select>
                </div>
                <div>
                    <label htmlFor="rowField2" className="block text-sm font-medium text-gray-600 mb-1">Lignes (Niv 2)</label>
                    <select id="rowField2" value={rowField2} onChange={e => setRowField2(e.target.value as GroupableField | 'none')} className="w-full p-2 border rounded-md bg-white">
                        <option value="none">Aucun</option>
                        {groupableFields.filter(f => f !== rowField).map(f => <option key={f} value={f}>{fieldNames[f]}</option>)}
                    </select>
                </div>
                <div>
                    <label htmlFor="colField" className="block text-sm font-medium text-gray-600 mb-1">Colonnes</label>
                    <select id="colField" value={colField} onChange={e => setColField(e.target.value as GroupableField | 'none')} className="w-full p-2 border rounded-md bg-white">
                        <option value="none">Aucune</option>
                        {groupableFields.map(f => <option key={f} value={f}>{fieldNames[f]}</option>)}
                    </select>
                </div>
                <div>
                    <label htmlFor="valueField" className="block text-sm font-medium text-gray-600 mb-1">Valeurs (Somme de)</label>
                    <select id="valueField" value={valueField} onChange={e => setValueField(e.target.value as ValueField)} className="w-full p-2 border rounded-md bg-white">
                        {Object.entries(valueFieldNames).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                    </select>
                </div>
            </div>
        </div>
        
        <div className="p-4 bg-gray-50 rounded-lg">
            <h3 className="font-semibold text-lg mb-3 text-gray-700">Filtres</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                 <div>
                    <label htmlFor="filterDranef" className="block text-sm font-medium text-gray-600 mb-1">Filtrer par DRANEF</label>
                    <select id="filterDranef" value={filterDranef} onChange={e => setFilterDranef(e.target.value)} className="w-full p-2 border rounded-md bg-white">
                        <option value="all">Toutes les DRANEF</option>
                        {dranefOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                 </div>
                 <div>
                    <label htmlFor="filterSpecies" className="block text-sm font-medium text-gray-600 mb-1">Filtrer par Espèce</label>
                    <select id="filterSpecies" value={filterSpecies} onChange={e => setFilterSpecies(e.target.value)} className="w-full p-2 border rounded-md bg-white">
                        <option value="all">Toutes les Espèces</option>
                        {speciesOptions.filter(o => o !== 'all').map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                 </div>
            </div>
        </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left text-gray-500">
          <thead className="text-xs text-gray-700 uppercase bg-gray-100">
            <tr>
              <th className="px-6 py-3 sticky left-0 bg-gray-100 z-10">{fieldNames[rowField]}{rowField2 !== 'none' ? ` / ${fieldNames[rowField2]}`: ''}</th>
              {pivotData.cols.map(c => <th key={c} className="px-6 py-3 text-right">{c}</th>)}
              <th className="px-6 py-3 text-right font-bold">Total Général</th>
            </tr>
          </thead>
          <tbody>
            {pivotData.isHierarchical 
             ? Array.from(pivotData.data.entries()).map(([rKey1, group1]) => (
                <React.Fragment key={rKey1}>
                    <tr className="bg-gray-200 border-b font-bold text-gray-800">
                        <td className="px-6 py-3 sticky left-0 bg-gray-200 z-10">{rKey1}</td>
                        {pivotData.cols.map(cKey => (
                            <td key={cKey} className="px-6 py-3 text-right font-mono">{group1.total.get(cKey)?.toLocaleString() || 0}</td>
                        ))}
                        <td className="px-6 py-3 text-right font-mono">{Array.from(group1.total.values()).reduce((a: number, b: number) => a + b, 0).toLocaleString()}</td>
                    </tr>
                    {Array.from(group1.rows.entries()).map(([rKey2, rowData]) => (
                        <tr key={`${rKey1}-${rKey2}`} className="bg-white border-b hover:bg-gray-50">
                            <td className="px-6 py-4 sticky left-0 bg-white hover:bg-gray-50 z-10 pl-10">{rKey2}</td>
                            {pivotData.cols.map(cKey => (
                                <td key={cKey} className="px-6 py-4 text-right font-mono">{rowData.get(cKey)?.toLocaleString() || 0}</td>
                            ))}
                            <td className="px-6 py-4 text-right font-mono font-bold">{Array.from(rowData.values()).reduce((a: number, b: number) => a + b, 0).toLocaleString()}</td>
                        </tr>
                    ))}
                </React.Fragment>
             ))
             : pivotData.rows.map(r => (
              <tr key={r} className="bg-white border-b hover:bg-gray-50">
                <th scope="row" className="px-6 py-4 font-medium text-gray-900 whitespace-nowrap sticky left-0 bg-white hover:bg-gray-50 z-10">{r}</th>
                {pivotData.cols.map(c => <td key={c} className="px-6 py-4 text-right font-mono">{pivotData.data.get(r)?.get(c)?.toLocaleString() || 0}</td>)}
                <td className="px-6 py-4 text-right font-mono font-bold">{pivotData.rowTotals.get(r)?.toLocaleString() || 0}</td>
              </tr>
            ))}
          </tbody>
           <tfoot className="bg-gray-100 font-bold">
              <tr className="border-t-2 border-gray-300">
                <th scope="row" className="px-6 py-3 sticky left-0 bg-gray-100 z-10">Total Général</th>
                {pivotData.cols.map(c => <td key={c} className="px-6 py-3 text-right font-mono">{pivotData.colTotals.get(c)?.toLocaleString() || 0}</td>)}
                <td className="px-6 py-3 text-right font-mono text-lg">{pivotData.grandTotal.toLocaleString()}</td>
              </tr>
           </tfoot>
        </table>
        {perimeters.length > 0 && (pivotData.rows.length === 0 && !pivotData.isHierarchical) && <p className="text-center text-gray-500 py-8">Aucun résultat pour les filtres actuels.</p>}
        {perimeters.length === 0 && <p className="text-center text-gray-500 py-8">Aucune donnée à afficher. Veuillez importer un fichier.</p>}
      </div>
    </div>
  );
};

export default ReportDashboard;