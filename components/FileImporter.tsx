
import React, { useState, useCallback } from 'react';
import { Perimeter } from '../types';
import { parsePerimeters } from '../services/excelService';
import { UploadIcon } from './icons';

interface FileImporterProps {
  onDataLoaded: (data: Perimeter[]) => void;
}

const FileImporter: React.FC<FileImporterProps> = ({ onDataLoaded }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setLoading(true);
      setError(null);
      setFileName(file.name);
      try {
        const data = await parsePerimeters(file);
        onDataLoaded(data);
      } catch (err: any) {
        setError(err.message || 'Erreur lors du traitement du fichier.');
      } finally {
        setLoading(false);
      }
    }
  }, [onDataLoaded]);

  return (
    <div className="bg-white rounded-lg shadow-lg p-8 max-w-2xl mx-auto text-center">
      <div className="flex flex-col items-center justify-center">
        <UploadIcon className="h-16 w-16 text-green-600 mb-4" />
        <h2 className="text-2xl font-bold text-gray-800 mb-2">Importer les Données des Périmètres</h2>
        <p className="text-gray-600 mb-6">
          Sélectionnez un fichier Excel (.xlsx, .xls).<br/>
          Colonnes requises : <code className="bg-gray-200 text-sm p-1 rounded">DRANEF</code>, <code className="bg-gray-200 text-sm p-1 rounded">DPANEF</code>, <code className="bg-gray-200 text-sm p-1 rounded">Nom Perimetre</code>, <code className="bg-gray-200 text-sm p-1 rounded">Espece</code>, <code className="bg-gray-200 text-sm p-1 rounded">Demande</code>.<br/>
          Colonnes optionnelles : <code className="bg-gray-200 text-sm p-1 rounded">Latitude</code>, <code className="bg-gray-200 text-sm p-1 rounded">Longitude</code>.
        </p>
        <label htmlFor="file-upload" className={`inline-block px-6 py-3 rounded-lg text-white font-semibold cursor-pointer transition-transform transform hover:scale-105 ${loading ? 'bg-gray-400' : 'bg-green-600 hover:bg-green-700'}`}>
          {loading ? 'Chargement...' : 'Choisir un fichier'}
        </label>
        <input id="file-upload" type="file" className="hidden" accept=".xlsx, .xls" onChange={handleFileChange} disabled={loading} />
        {fileName && !loading && <p className="mt-4 text-gray-500">Fichier sélectionné : {fileName}</p>}
        {error && <p className="mt-4 text-red-600 bg-red-100 p-3 rounded-lg">{error}</p>}
      </div>
    </div>
  );
};

export default FileImporter;
