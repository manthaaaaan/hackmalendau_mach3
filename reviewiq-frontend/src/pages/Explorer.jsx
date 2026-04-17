import React, { useState, useMemo, useEffect } from 'react';
import useStore from '../store/useStore';
import { 
    Search, Filter, ChevronDown, ChevronRight, Download, Bot, Copy, 
    MessageSquareWarning, AlertCircle, CheckCircle2, ChevronLeft, ChevronRight as NavRight, Flame 
} from 'lucide-react';

const Explorer = () => {
    const { reviews, analyzed } = useStore();
    
    const [sentimentFilter, setSentimentFilter] = useState('All');
    const [issueFilter, setIssueFilter] = useState('All');
    const [langFilter, setLangFilter] = useState('All');
    const [showBots, setShowBots] = useState(true);
    const [showDuplicates, setShowDuplicates] = useState(true);
    const [showAmbiguousOnly, setShowAmbiguousOnly] = useState(false);
    const [searchText, setSearchText] = useState('');
    
    const [currentPage, setCurrentPage] = useState(1);
    const [expandedRows, setExpandedRows] = useState(new Set());
    
    // Reset page on filter change
    useEffect(() => {
        setCurrentPage(1);
    }, [sentimentFilter, issueFilter, langFilter, showBots, showDuplicates, showAmbiguousOnly, searchText]);

    // Derived Lookups
    const uniqueIssues = useMemo(() => {
        const issues = new Set();
        analyzed.forEach(a => { if (a.primary_issue) issues.add(a.primary_issue); });
        return Array.from(issues).sort();
    }, [analyzed]);
    
    const uniqueLangs = useMemo(() => {
        const langs = new Set();
        reviews.forEach(r => { if (r.language) langs.add(r.language); });
        return Array.from(langs).sort();
    }, [reviews]);
    
    const combinedData = useMemo(() => {
        const analysisMap = {};
        analyzed.forEach(a => { analysisMap[a.review_id] = a; });
        
        return reviews.map(r => {
            return { ...r, analysis: analysisMap[r.review_id] || null };
        });
    }, [reviews, analyzed]);

    const filteredData = useMemo(() => {
        return combinedData.filter(row => {
            // Text Search
            if (searchText && !row.review_text?.toLowerCase().includes(searchText.toLowerCase())) return false;
            
            // Toggles
            if (!showBots && row.is_bot) return false;
            if (!showDuplicates && row.is_duplicate) return false;
            
            const analysis = row.analysis || {};
            
            if (showAmbiguousOnly && !analysis.is_ambiguous && !analysis.is_sarcastic) return false;
            
            if (sentimentFilter !== 'All' && analysis.sentiment_label !== sentimentFilter.toLowerCase()) return false;
            if (issueFilter !== 'All' && analysis.primary_issue !== issueFilter) return false;
            
            // Standardize raw case matches for language
            if (langFilter !== 'All' && String(row.language).toLowerCase() !== String(langFilter).toLowerCase()) return false;
            
            return true;
        });
    }, [combinedData, searchText, showBots, showDuplicates, showAmbiguousOnly, sentimentFilter, issueFilter, langFilter]);

    const pageSize = 25;
    const totalPages = Math.ceil(filteredData.length / pageSize) || 1;
    const paginatedData = filteredData.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const toggleRow = (id) => {
        const newSet = new Set(expandedRows);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setExpandedRows(newSet);
    };

    const handleExport = () => {
        const header = "review_id,product_category,rating,language,is_bot,is_duplicate,sentiment,primary_issue,primary_location,is_ambiguous,is_sarcastic,review_text\n";
        const csvRows = filteredData.map(r => {
            const a = r.analysis || {};
            const text = `"${(r.review_text || '').replace(/"/g, '""')}"`;
            return `${r.review_id},${r.product_category || ''},${r.rating || ''},${r.language || ''},${r.is_bot},${r.is_duplicate},${a.sentiment_label || ''},${a.primary_issue || ''},${a.primary_location || ''},${a.is_ambiguous || false},${a.is_sarcastic || false},${text}`;
        });
        
        const blob = new Blob([header + csvRows.join('\n')], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'reviewiq_filtered_export.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    const isRatingMismatch = (rating, sentiment) => {
        if (!rating || !sentiment) return false;
        const r = parseFloat(rating);
        if (r >= 4 && sentiment === 'negative') return true;
        if (r <= 2 && sentiment === 'positive') return true;
        return false;
    };

    return (
        <div className="w-full h-full pb-10 flex flex-col gap-6 animate-in fade-in">
            <div className="flex items-end justify-between">
                <div>
                    <h2 className="text-3xl font-heading font-bold text-white tracking-widest flex items-center gap-3">
                        <Search size={28} className="text-accent" />
                        Raw Analysis Explorer
                    </h2>
                    <p className="text-muted mt-2 tracking-wide font-medium">Deep-dive multidimensional search filtering all verified datasets.</p>
                </div>
                <button 
                    onClick={handleExport}
                    className="flex justify-center items-center gap-2 px-6 py-3 bg-card border border-gray-700 hover:border-accent hover:text-accent rounded-xl text-sm font-bold tracking-widest uppercase transition-all shadow-lg"
                >
                    <Download size={16} /> Export Filtered CSV
                </button>
            </div>

            {/* --- FILTER CONTROL BOARD --- */}
            <div className="bg-card border border-gray-800 p-6 rounded-3xl shadow-xl flex flex-col gap-5 relative z-10 w-full overflow-hidden">
                <div className="flex items-center gap-4 border-b border-gray-800 pb-5">
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-3 text-muted/60" size={18} />
                        <input 
                            type="text" 
                            placeholder="Search literal review text occurrences..." 
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            className="w-full bg-surface border border-gray-700 focus:border-accent py-2.5 pl-12 pr-4 rounded-xl text-sm font-medium text-slate-200 outline-none transition-colors w-full"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 lg:gap-6 justify-between w-full">
                    <div className="flex flex-wrap gap-4 items-center">
                        <div className="flex flex-col">
                            <span className="text-[10px] text-muted font-bold tracking-widest uppercase mb-1.5 ml-1">Sentiment Mask</span>
                            <select 
                                value={sentimentFilter} 
                                onChange={(e) => setSentimentFilter(e.target.value)}
                                className="bg-surface border border-gray-700 rounded-lg px-4 py-2 text-sm text-slate-300 outline-none cursor-pointer focus:border-accent w-40"
                            >
                                <option value="All">All Sentiments</option>
                                <option value="Positive">Positive</option>
                                <option value="Negative">Negative</option>
                                <option value="Neutral">Neutral</option>
                            </select>
                        </div>

                        <div className="flex flex-col">
                            <span className="text-[10px] text-muted font-bold tracking-widest uppercase mb-1.5 ml-1">Issue NLP Isolation</span>
                            <select 
                                value={issueFilter} 
                                onChange={(e) => setIssueFilter(e.target.value)}
                                className="bg-surface border border-gray-700 rounded-lg px-4 py-2 text-sm text-slate-300 outline-none cursor-pointer focus:border-accent w-48"
                            >
                                <option value="All">All Issues Mapped</option>
                                {uniqueIssues.map(iss => <option key={iss} value={iss}>{iss.replace(/_/g, ' ')}</option>)}
                            </select>
                        </div>

                        <div className="flex flex-col">
                            <span className="text-[10px] text-muted font-bold tracking-widest uppercase mb-1.5 ml-1">Detected Linguistics</span>
                            <select 
                                value={langFilter} 
                                onChange={(e) => setLangFilter(e.target.value)}
                                className="bg-surface border border-gray-700 rounded-lg px-4 py-2 text-sm text-slate-300 outline-none cursor-pointer focus:border-accent w-40"
                            >
                                <option value="All">Global Dialects</option>
                                {uniqueLangs.map(l => <option key={l} value={l}>{l.toUpperCase()}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center flex-wrap gap-4 pt-4 lg:pt-0">
                        <label className="flex items-center gap-2 cursor-pointer group">
                            <input 
                                type="checkbox" 
                                checked={showBots} 
                                onChange={(e) => setShowBots(e.target.checked)}
                                className="w-4 h-4 cursor-pointer accent-danger rounded"
                            />
                            <span className="text-sm font-semibold tracking-wide text-slate-400 group-hover:text-white transition-colors">Show Bots</span>
                        </label>
                        <div className="w-px h-5 bg-gray-800"></div>
                        <label className="flex items-center gap-2 cursor-pointer group">
                            <input 
                                type="checkbox" 
                                checked={showDuplicates} 
                                onChange={(e) => setShowDuplicates(e.target.checked)}
                                className="w-4 h-4 cursor-pointer accent-warning rounded"
                            />
                            <span className="text-sm font-semibold tracking-wide text-slate-400 group-hover:text-white transition-colors">Show Duplicates</span>
                        </label>
                        <div className="w-px h-5 bg-gray-800"></div>
                        <label className="flex items-center gap-2 cursor-pointer group">
                            <input 
                                type="checkbox" 
                                checked={showAmbiguousOnly} 
                                onChange={(e) => setShowAmbiguousOnly(e.target.checked)}
                                className="w-4 h-4 cursor-pointer accent-accent rounded"
                            />
                            <span className="text-sm font-semibold tracking-wide text-slate-400 group-hover:text-white transition-colors">Ambiguous / Sarcastic Only</span>
                        </label>
                    </div>
                </div>
            </div>

            {/* --- DATA TABLE COMPONENT --- */}
            <div className="bg-card border border-gray-800 rounded-3xl shadow-xl w-full flex-1 overflow-hidden flex flex-col relative z-0">
                <div className="flex-1 overflow-auto w-full">
                    <table className="w-full text-left border-collapse min-w-[1000px]">
                        <thead className="sticky top-0 z-20">
                            <tr>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-muted text-xs tracking-widest uppercase font-bold w-12 text-center">#</th>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-muted text-xs tracking-widest uppercase font-bold w-2/5">Review Text Base</th>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-muted text-xs tracking-widest uppercase font-bold whitespace-nowrap">Product Area</th>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-muted text-xs tracking-widest uppercase font-bold whitespace-nowrap">Sentiment</th>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-muted text-xs tracking-widest uppercase font-bold whitespace-nowrap">Mapped Issue</th>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-muted text-xs tracking-widest uppercase font-bold whitespace-nowrap">Loc</th>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-muted text-xs tracking-widest uppercase font-bold w-32">Integrity Flags</th>
                            </tr>
                        </thead>
                        <tbody className="w-full">
                            {paginatedData.length > 0 ? paginatedData.map((row, idx) => {
                                const a = row.analysis || {};
                                const isBot = row.is_bot;
                                const isDup = row.is_duplicate;
                                const isSarcastic = a.is_sarcastic;
                                const isAmbig = a.is_ambiguous;
                                const isNegative = a.sentiment_label === 'negative';
                                
                                const isExpanded = expandedRows.has(row.review_id);
                                const actualIdx = (currentPage - 1) * pageSize + idx + 1;

                                // Dynamically assemble strict table row boundary colors mapping specifications
                                let rowBorder = 'border-l-4 border-transparent';
                                let rowBg = 'bg-card hover:bg-surface/60 transition-colors';
                                let textStyle = 'text-slate-200';

                                if (isBot) {
                                    rowBorder = 'border-l-4 border-danger shadow-[inset_2px_0_10px_rgba(239,68,68,0.1)]';
                                    rowBg = 'bg-danger/5 hover:bg-danger/10';
                                    textStyle = 'text-muted/60 opacity-60';
                                } else if (isSarcastic || isAmbig) {
                                    rowBorder = 'border-l-4 border-warning shadow-[inset_2px_0_10px_rgba(245,158,11,0.1)]';
                                } else if (isNegative && !isDup) {
                                    rowBg = 'bg-danger/5 hover:bg-danger/10';
                                }

                                const truncateTxt = (str) => {
                                    if (!str) return '';
                                    return str.length > 80 ? str.slice(0, 80) + '...' : str;
                                };

                                return (
                                    <React.Fragment key={row.review_id}>
                                        <tr 
                                            onClick={() => toggleRow(row.review_id)}
                                            className={`cursor-pointer group ${rowBg}`}
                                        >
                                            <td className={`p-4 border-b border-gray-800 ${rowBorder} text-center`}>
                                                <div className="flex items-center justify-center gap-2">
                                                    {isExpanded ? <ChevronDown size={14} className="text-muted"/> : <ChevronRight size={14} className="text-muted"/>}
                                                    <span className="text-xs font-mono text-muted group-hover:text-white transition-colors">{actualIdx}</span>
                                                </div>
                                            </td>
                                            <td className={`p-4 border-b border-gray-800 text-sm font-medium ${textStyle}`}>
                                                {truncateTxt(row.review_text)}
                                            </td>
                                            <td className="p-4 border-b border-gray-800 text-xs font-bold text-slate-300 uppercase tracking-widest whitespace-nowrap">
                                                {row.product_category || 'N/A'}
                                            </td>
                                            <td className="p-4 border-b border-gray-800 text-xs uppercase font-bold tracking-widest whitespace-nowrap">
                                                {a.sentiment_label === 'positive' && <span className="text-success bg-success/10 px-2.5 py-1 rounded">Positive</span>}
                                                {a.sentiment_label === 'negative' && <span className="text-danger bg-danger/10 px-2.5 py-1 rounded">Negative</span>}
                                                {a.sentiment_label === 'neutral' && <span className="text-muted bg-surface border border-gray-700 px-2.5 py-1 rounded">Neutral</span>}
                                                {!a.sentiment_label && <span className="text-muted">Unrated</span>}
                                            </td>
                                            <td className="p-4 border-b border-gray-800 text-xs text-slate-300 font-bold tracking-widest uppercase whitespace-nowrap">
                                                {a.primary_issue ? a.primary_issue.replace(/_/g, ' ') : '-'}
                                            </td>
                                            <td className="p-4 border-b border-gray-800 text-xs text-slate-400 font-bold uppercase tracking-wider whitespace-nowrap">
                                                {a.primary_location || row.language?.toUpperCase() || '-'}
                                            </td>
                                            <td className="p-4 border-b border-gray-800 whitespace-nowrap">
                                                <div className="flex items-center gap-1">
                                                    {isBot && <Bot size={16} className="text-danger drop-shadow-md" />}
                                                    {isDup && <Copy size={16} className="text-warning/70 drop-shadow-md" />}
                                                    {(isSarcastic || isAmbig) && <MessageSquareWarning size={16} className="text-warning drop-shadow-md" />}
                                                    {!isBot && !isDup && !isSarcastic && !isAmbig && <span className="text-muted text-xs">—</span>}
                                                </div>
                                            </td>
                                        </tr>

                                        {/* EXPANDABLE FLUID ROW */}
                                        {isExpanded && (
                                            <tr>
                                                <td colSpan={7} className="p-8 bg-black/40 border-b-2 border-gray-800 relative shadow-inner overflow-hidden animate-in slide-in-from-top-2 duration-300 ease-in-out">
                                                    <div className="absolute left-0 top-0 w-1 h-full bg-accent"></div>
                                                    <div className="flex flex-col lg:flex-row gap-8 max-w-6xl">
                                                        
                                                        {/* Left Side Texts */}
                                                        <div className="flex-1 space-y-5">
                                                            <div className="bg-card border border-gray-700 rounded-2xl p-5 shadow-lg relative">
                                                                <Quote size={20} className="text-gray-700 absolute top-4 right-4" />
                                                                <h4 className="text-[10px] text-muted font-bold tracking-widest uppercase mb-3">Literal Customer Verbatim</h4>
                                                                <p className="text-slate-200 text-sm leading-relaxed italic pr-6 pb-2">
                                                                    "{row.review_text}"
                                                                </p>
                                                            </div>
                                                            <div className="flex items-center gap-4 flex-wrap">
                                                                {isSarcastic && <span className="px-3 py-1.5 bg-warning/20 text-warning border border-warning/40 text-xs font-bold tracking-widest uppercase rounded-lg shadow-sm flex items-center gap-2"><Flame size={14}/> Sarcasm Detected</span>}
                                                                {isAmbig && <span className="px-3 py-1.5 bg-warning/10 text-warning/80 border border-warning/30 text-xs font-bold tracking-widest uppercase rounded-lg shadow-sm flex items-center gap-2"><AlertCircle size={14}/> Ambiguous Meaning</span>}
                                                                {isBot && <span className="px-3 py-1.5 bg-danger/20 text-danger border border-danger/40 text-xs font-bold tracking-widest uppercase rounded-lg shadow-sm flex items-center gap-2"><Bot size={14}/> Bot Velocity Filtered</span>}
                                                                
                                                                {isRatingMismatch(row.rating, a.sentiment_label) ? (
                                                                    <div className="px-3 py-1 bg-danger/10 border-l-2 border-danger text-danger text-xs font-bold flex items-center gap-2 uppercase tracking-wide">
                                                                        <MessageSquareWarning size={14}/> 
                                                                        Rating {row.rating}★ vs {a.sentiment_label} mismatch
                                                                    </div>
                                                                ) : (
                                                                    <div className="text-muted text-xs font-mono bg-surface border border-gray-800 px-3 py-1.5 rounded-lg flex gap-2 items-center">
                                                                        Raw Rating: <span className="text-white font-bold">{row.rating}★</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Right Side NLP Diagnostics */}
                                                        <div className="w-full lg:w-[400px] bg-card border border-gray-700 p-5 rounded-2xl flex flex-col shadow-lg shrink-0">
                                                            <h4 className="text-[10px] text-muted font-bold tracking-widest uppercase mb-4 border-b border-gray-800 pb-3">Raw Zero-Shot Inference Arrays</h4>
                                                            <div className="space-y-4">
                                                                {a.issues && a.issues.length > 0 ? a.issues.map((iss, i) => {
                                                                    const confidence = (iss.score * 100);
                                                                    const barClr = confidence > 75 ? 'bg-success' : confidence > 40 ? 'bg-accent' : 'bg-warning';
                                                                    return (
                                                                        <div key={i} className="flex flex-col gap-2">
                                                                            <div className="flex justify-between items-end">
                                                                                <span className="text-xs text-slate-300 font-bold uppercase tracking-wider">{iss.label.replace(/_/g, ' ')}</span>
                                                                                <span className="text-[10px] text-muted font-mono">{confidence.toFixed(1)}%</span>
                                                                            </div>
                                                                            <div className="w-full h-1.5 bg-gray-800 rounded-full overflow-hidden flex">
                                                                                <div style={{width: `${confidence}%`}} className={`h-full ${barClr} transition-all`}></div>
                                                                            </div>
                                                                        </div>
                                                                    )
                                                                }) : (
                                                                    <p className="text-xs text-muted/50 italic py-4">No granular Zero-Shot arrays interpolated across this text surface.</p>
                                                                )}
                                                            </div>
                                                            
                                                            {(a.locations || []).length > 0 && (
                                                                <div className="mt-6 pt-4 border-t border-gray-800">
                                                                    <h4 className="text-[10px] text-muted font-bold tracking-widest uppercase mb-3">Extrapolated Geography via NER</h4>
                                                                    <div className="flex gap-2 flex-wrap">
                                                                        {a.locations.map((loc, i) => (
                                                                            <span key={i} className="text-xs text-accent bg-accent/10 border border-accent/20 px-2.5 py-1 rounded font-bold uppercase tracking-widest">
                                                                                {loc}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>

                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            }) : (
                                <tr>
                                    <td colSpan={7} className="p-20 text-center">
                                        <Search size={40} className="text-muted/20 mx-auto mb-4" />
                                        <p className="text-lg text-slate-400 font-bold tracking-widest uppercase">No verified arrays match current isolated parameters.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* PAGINATION CHUNK */}
                {totalPages > 1 && (
                    <div className="border-t border-gray-800 bg-surface/50 p-4 flex items-center justify-between text-sm sticky bottom-0">
                        <span className="text-muted font-medium font-mono uppercase tracking-widest text-[10px]">
                            Extracting array elements <span className="text-white font-bold">{Math.min(filteredData.length, (currentPage - 1) * pageSize + 1)} - {Math.min(filteredData.length, currentPage * pageSize)}</span> of <span className="text-accent">{filteredData.length}</span>
                        </span>
                        
                        <div className="flex gap-2 isolate">
                            <button 
                                disabled={currentPage === 1}
                                onClick={() => setCurrentPage(p => p - 1)}
                                className="p-2 bg-card border border-gray-700 rounded-md hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all text-muted hover:text-white"
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <div className="flex items-center justify-center font-mono font-bold px-4 text-xs bg-card border border-gray-700 rounded-md text-white">
                                Page {currentPage} / {totalPages}
                            </div>
                            <button 
                                disabled={currentPage === totalPages}
                                onClick={() => setCurrentPage(p => p + 1)}
                                className="p-2 bg-card border border-gray-700 rounded-md hover:bg-gray-800 disabled:opacity-30 disabled:cursor-not-allowed transition-all text-muted hover:text-white"
                            >
                                <NavRight size={16} />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Explorer;
