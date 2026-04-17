import React, { useState, useRef } from 'react';
import client from '../api/client';
import useStore from '../store/useStore';
import { Upload as UploadIcon, CheckCircle, Loader2, FileJson, ArrowRight, AlertTriangle } from 'lucide-react';

const Upload = () => {
    const { setReviews, setAnalyzed, setCurrentStep } = useStore();
    const [file, setFile] = useState(null);
    const [jsonText, setJsonText] = useState('');
    const [status, setStatus] = useState('idle'); // idle, ingesting, analyzing, completed, error
    const [ingestStats, setIngestStats] = useState(null);
    const [errorMsg, setErrorMsg] = useState(null);
    const fileInputRef = useRef(null);

    const handleDrop = (e) => {
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            const f = e.dataTransfer.files[0];
            if (f.name.toLowerCase().endsWith('.csv')) {
                setFile(f);
                setErrorMsg(null);
            } else {
                setErrorMsg("Only CSV files are supported in the dropzone.");
            }
        }
    };

    const handleFileChange = (e) => {
        if (e.target.files && e.target.files[0]) {
            setFile(e.target.files[0]);
            setErrorMsg(null);
        }
    };

    const handleIngest = async () => {
        if (!file && !jsonText.trim()) {
            setErrorMsg("Please upload a CSV file or paste JSON data to proceed.");
            return;
        }
        
        setErrorMsg(null);
        setStatus('ingesting');

        try {
            let ingestResponse;
            if (file) {
                const formData = new FormData();
                formData.append('file', file);
                ingestResponse = await client.post('/api/ingest', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
            } else {
                let parsed;
                try {
                    parsed = JSON.parse(jsonText);
                } catch (pe) {
                    throw new Error("Invalid JSON format provided in the text box.");
                }
                const payload = Array.isArray(parsed) ? { reviews: parsed } : parsed;
                ingestResponse = await client.post('/api/ingest', payload);
            }

            setIngestStats(ingestResponse.data);
            setStatus('analyzing');

            // Trigger the heavy ML pipeline
            const analyzeResponse = await client.post('/api/analyze');
            setAnalyzed(analyzeResponse.data.results || []);

            // Now synchronize the Zustand store with complete sanitized tables
            const reviewsResp = await client.get('/api/reviews');
            setReviews(reviewsResp.data || []);

            setStatus('completed');
            
        } catch (err) {
            console.error(err);
            setStatus('error');
            setErrorMsg(err.response?.data?.detail || err.message || "An unexpected pipeline error occurred.");
        }
    };

    const StepCard = ({ num, title, isActive, isDone }) => {
        return (
            <div className={`p-5 rounded-xl border flex items-center gap-4 transition-all duration-500 ${
                isDone 
                    ? 'bg-success/5 border-success/30' 
                    : isActive 
                        ? 'bg-accent/10 border-accent/50 shadow-[0_0_15px_rgba(0,212,255,0.15)] scale-[1.02]' 
                        : 'bg-surface border-gray-800 opacity-60'
            }`}>
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold shadow-lg ${
                    isDone 
                        ? 'bg-success text-white' 
                        : isActive 
                            ? 'bg-accent text-navy' 
                            : 'bg-gray-800 text-muted'
                }`}>
                    {isDone ? <CheckCircle size={20} /> : isActive ? <Loader2 size={20} className="animate-spin" /> : num}
                </div>
                <span className={`font-semibold tracking-wide text-lg ${
                    isDone ? 'text-success' : isActive ? 'text-accent' : 'text-muted'
                }`}>
                    {title}
                </span>
            </div>
        );
    };

    return (
        <div className="max-w-4xl mx-auto py-6">
            <div className="mb-10 text-center">
                <h2 className="text-4xl font-heading font-bold text-white mb-3 tracking-wide">Data Ingestion</h2>
                <p className="text-muted text-lg">Upload your raw customer reviews to begin the multi-modal ML analysis pipeline.</p>
            </div>

            {(status === 'idle' || status === 'error') && (
                <div className="space-y-8 animate-in fade-in duration-500">
                    <div 
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className="border-2 border-dashed border-gray-700 hover:border-accent bg-surface hover:bg-surface/60 rounded-3xl p-14 text-center cursor-pointer transition-all duration-300 flex flex-col items-center justify-center gap-5 group shadow-lg"
                    >
                        <div className="bg-navy border border-gray-800 w-20 h-20 rounded-full flex items-center justify-center group-hover:scale-110 group-hover:border-accent/40 transition-all duration-300 shadow-xl">
                            <UploadIcon size={36} className="text-accent" />
                        </div>
                        <div>
                            <h3 className="text-2xl font-heading text-white mb-1">Select a CSV file to upload</h3>
                            <p className="text-muted">or drag and drop it perfectly here</p>
                        </div>
                        {file && (
                            <div className="mt-2 px-5 py-2.5 bg-accent/10 border border-accent/20 text-accent rounded-full text-sm font-bold flex items-center gap-2 shadow-lg">
                                <CheckCircle size={18}/> {file.name}
                            </div>
                        )}
                        <input 
                            type="file" 
                            accept=".csv" 
                            className="hidden" 
                            ref={fileInputRef}
                            onChange={handleFileChange} 
                        />
                    </div>

                    <div className="relative flex items-center">
                        <div className="flex-grow border-t border-gray-800"></div>
                        <span className="flex-shrink-0 mx-6 text-muted text-sm font-bold tracking-widest bg-navy px-2">OR PASTE JSON ARRAY</span>
                        <div className="flex-grow border-t border-gray-800"></div>
                    </div>

                    <div className="bg-surface rounded-2xl border border-gray-800 overflow-hidden focus-within:border-accent transition-colors duration-300 shadow-lg">
                        <div className="bg-card px-5 py-3 flex items-center gap-3 border-b border-gray-800">
                            <FileJson size={18} className="text-muted" />
                            <span className="text-xs text-muted font-bold tracking-wider">RAW JSON PAYLOAD</span>
                        </div>
                        <textarea
                            className="w-full h-40 bg-transparent text-sm font-mono p-5 text-slate-300 focus:outline-none resize-none leading-relaxed"
                            placeholder='[\n  {\n    "review_id": "r1",\n    "review_text": "Great product..."\n  }\n]'
                            value={jsonText}
                            onChange={(e) => setJsonText(e.target.value)}
                        ></textarea>
                    </div>

                    {errorMsg && (
                        <div className="p-4 bg-danger/10 border border-danger/20 rounded-xl text-danger font-medium flex items-center gap-3 shadow-lg">
                            <AlertTriangle size={20}/> {errorMsg}
                        </div>
                    )}

                    <button 
                        onClick={handleIngest}
                        className="w-full py-5 rounded-2xl bg-accent text-navy font-bold text-xl hover:shadow-[0_0_40px_rgba(0,212,255,0.3)] transition-all hover:-translate-y-1"
                    >
                        Ingest Reviews
                    </button>
                </div>
            )}

            {(status === 'ingesting' || status === 'analyzing' || status === 'completed') && (
                <div className="space-y-8 animate-in fade-in duration-700">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        <StepCard num="1" title="Deduplication System" isActive={status === 'ingesting'} isDone={status !== 'ingesting'} />
                        <StepCard num="2" title="User Bot Detection" isActive={status === 'ingesting'} isDone={status !== 'ingesting'} />
                        <StepCard num="3" title="NLP Language Detection" isActive={status === 'ingesting'} isDone={status !== 'ingesting'} />
                        <StepCard num="4" title="HuggingFace ML Assessment" isActive={status === 'analyzing'} isDone={status === 'completed'} />
                    </div>
                    
                    {status === 'completed' && ingestStats && (
                        <div className="mt-10 bg-surface border border-gray-800 rounded-3xl p-10 shadow-2xl relative overflow-hidden transition-all duration-700 ease-in-out transform scale-100 opacity-100">
                            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-accent via-emerald-400 to-success"></div>
                            
                            <h3 className="text-3xl font-heading mb-8 flex items-center gap-4">
                                <CheckCircle className="text-success drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]" size={36}/> 
                                Pipeline Complete
                            </h3>
                            
                            <div className="grid grid-cols-2 gap-6 mb-10">
                                <div className="bg-card rounded-2xl p-6 flex flex-col justify-center border border-gray-800 relative overflow-hidden group">
                                    <div className="absolute right-[-10px] bottom-[-20px] opacity-10 group-hover:opacity-20 transition-opacity">
                                        <CheckCircle size={100} />
                                    </div>
                                    <p className="text-4xl font-bold text-white mb-1"><span className="text-success">✓</span> {ingestStats.ingested}</p>
                                    <p className="text-muted text-sm font-bold tracking-widest uppercase">Verified Reviews</p>
                                </div>
                                
                                <div className="bg-card rounded-2xl p-6 flex flex-col justify-center border border-warning/10 relative overflow-hidden group">
                                    <div className="absolute right-[-10px] bottom-[-20px] opacity-[0.05] group-hover:opacity-[0.15] transition-opacity">
                                        <AlertTriangle size={100} className="text-warning"/>
                                    </div>
                                    <p className="text-4xl font-bold text-white mb-1"><span className="text-warning">⚠</span> {ingestStats.bots_flagged}</p>
                                    <p className="text-warning/70 text-sm font-bold tracking-widest uppercase">Bots Flagged</p>
                                </div>
                                
                                <div className="bg-card rounded-2xl p-6 flex flex-col justify-center border border-warning/10 relative overflow-hidden group">
                                    <div className="absolute right-[-10px] bottom-[-20px] opacity-[0.05] group-hover:opacity-[0.15] transition-opacity">
                                        <AlertTriangle size={100} className="text-warning"/>
                                    </div>
                                    <p className="text-4xl font-bold text-white mb-1"><span className="text-warning">⚠</span> {ingestStats.duplicates_flagged}</p>
                                    <p className="text-warning/70 text-sm font-bold tracking-widest uppercase">Duplicates Masked</p>
                                </div>
                                
                                <div className="bg-card rounded-2xl p-6 flex flex-col justify-center border border-gray-800 relative overflow-hidden group">
                                    <div className="absolute right-[-10px] bottom-[-10px] opacity-[0.05] group-hover:opacity-[0.1] transition-opacity font-bold text-9xl">
                                        🌍
                                    </div>
                                    <p className="text-2xl font-bold text-white mb-1 pr-4 truncate">
                                        <span className="text-2xl mr-2">🌍</span> 
                                        {ingestStats.languages_found?.join(', ') || 'Unknown'}
                                    </p>
                                    <p className="text-muted text-sm font-bold tracking-widest uppercase mt-1">Languages Found</p>
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <button 
                                    onClick={() => setCurrentStep('Dashboard')}
                                    className="px-8 py-4 bg-accent/10 hover:bg-accent hover:text-navy border border-accent text-accent font-bold rounded-xl transition-all flex items-center gap-3 group shadow-lg"
                                >
                                    Proceed to Dashboard 
                                    <ArrowRight className="group-hover:translate-x-1 transition-transform" size={20}/>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default Upload;
