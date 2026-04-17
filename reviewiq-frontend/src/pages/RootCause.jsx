import React, { useEffect, useState } from 'react';
import useStore from '../store/useStore';
import client from '../api/client';
import { ShieldAlert, Terminal, AlertTriangle, FileText, CheckCircle2, Copy as CopyIcon, Activity, AlertCircle } from 'lucide-react';

const RootCause = () => {
    const { rootcause, summary, setRootCause, setSummary, analyzed } = useStore();
    const [loading, setLoading] = useState(false);
    const [copiedContent, setCopiedContent] = useState(null);

    // Deep Fetch Sequence for Analytical Models
    useEffect(() => {
        if (!summary || rootcause?.length === 0) {
            setLoading(true);
            Promise.all([
                client.get('/api/rootcause').catch(() => ({ data: [] })),
                client.get('/api/summary').catch(() => ({ data: null }))
            ]).then(([rcRes, sumRes]) => {
                if (rcRes.data) setRootCause(rcRes.data);
                if (sumRes.data) setSummary(sumRes.data);
                setLoading(false);
            });
        }
    }, [summary, rootcause, setRootCause, setSummary]);

    const handleCopy = (ticket) => {
        const text = `TICKET: ${ticket.ticket_title}\nPRIORITY: ${ticket.priority}\nREGION: ${ticket.affected_region}\n\nDESCRIPTION: ${ticket.ticket_description}\nROOT CAUSE: ${ticket.root_cause}\nEVIDENCE: ${ticket.supporting_evidence}`;
        navigator.clipboard.writeText(text);
        setCopiedContent(ticket.ticket_title);
        setTimeout(() => setCopiedContent(null), 2000);
    };

    if (loading) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center animate-pulse">
                <Terminal size={48} className="text-accent/50 mb-6 animate-bounce" />
                <p className="text-xl font-heading text-slate-300 tracking-widest uppercase">Connecting to Claude LLM Intercept</p>
                <p className="text-sm text-muted mt-2 tracking-wide font-mono">Generating VP summaries and ticketing payloads...</p>
            </div>
        );
    }

    if (!summary && rootcause.length === 0) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center fade-in">
                <ShieldAlert size={40} className="text-muted/50 mb-4" />
                <p className="text-lg text-muted font-heading font-medium tracking-wide">No AI extrapolation available. Requires live timeline ingestion.</p>
            </div>
        );
    }

    const sortedTickets = [...(rootcause || [])].sort((a, b) => {
        const pA = a.priority || "P3";
        const pB = b.priority || "P3";
        return pA.localeCompare(pB);
    });

    // --- TABLE CALCS ---
    const matrix = {};
    const allTableIssues = new Set();
    
    analyzed.forEach(a => {
        const loc = a.primary_location || 'Nationwide';
        const issue = a.primary_issue;
        if (issue) {
            if (!matrix[loc]) matrix[loc] = {};
            matrix[loc][issue] = (matrix[loc][issue] || 0) + 1;
            allTableIssues.add(issue);
        }
    });

    const regions = Object.keys(matrix).sort();
    const sortedIssues = Array.from(allTableIssues).sort();

    const maxPerColumn = {};
    sortedIssues.forEach(iss => {
        let max = 0;
        regions.forEach(loc => {
            const count = matrix[loc][iss] || 0;
            if (count > max) max = count;
        });
        maxPerColumn[iss] = max;
    });

    return (
        <div className="w-full h-full pb-10 animate-in fade-in flex flex-col gap-8">
            <div className="flex items-end justify-between">
                <div>
                    <h2 className="text-3xl font-heading font-bold text-white tracking-widest flex items-center gap-3">
                        <ShieldAlert size={28} className="text-accent" />
                        AI Root Cause Diagnostics
                    </h2>
                    <p className="text-muted mt-2 tracking-wide">Automated inference architecture translating statistical anomaly densities into business actions.</p>
                </div>
            </div>

            {/* --- SECTION 1: EXECUTIVE SUMMARY --- */}
            {summary && (
                <div className="bg-card border border-gray-800 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
                    <div className="absolute -top-10 -right-10 p-6 opacity-[0.03] rotate-12">
                        <Terminal size={300}/>
                    </div>
                    
                    <h3 className="text-3xl font-heading font-bold text-white mb-6 border-b border-gray-800 pb-6 relative z-10 tracking-wide">
                        {summary.headline || "Unclassified Executive Analysis"}
                    </h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative z-10">
                        <div className="bg-surface/50 border border-gray-800 p-6 rounded-2xl shadow-inner">
                            <h4 className="text-sm font-bold text-muted tracking-widest uppercase mb-5 flex items-center gap-2">
                                <Activity size={16} className="text-accent" /> Key Findings Validation
                            </h4>
                            <ul className="space-y-4">
                                {summary.key_findings?.map((f, i) => (
                                    <li key={i} className="flex gap-3 text-slate-300 text-sm leading-relaxed">
                                        <div className="w-1.5 h-1.5 rounded-full bg-accent mt-2 flex-shrink-0 shadow-[0_0_5px_rgba(0,212,255,0.5)]"></div>
                                        <span>{f}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        
                        <div className="bg-danger/5 border border-danger/20 p-6 rounded-2xl shadow-inner">
                            <h4 className="text-sm font-bold text-danger tracking-widest uppercase mb-5 flex items-center gap-2">
                                <AlertTriangle size={16} /> Urgent Vector Flags
                            </h4>
                            <div className="flex flex-col gap-3">
                                {summary.urgent_flags?.map((f, i) => (
                                    <div key={i} className="bg-danger/10 text-danger border border-danger/30 text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm tracking-wide leading-relaxed relative overflow-hidden">
                                        <div className="absolute left-0 top-0 w-1 h-full bg-danger"></div>
                                        <span className="ml-2">⚠ {f}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="bg-success/5 border border-success/20 p-6 rounded-2xl shadow-inner">
                            <h4 className="text-sm font-bold text-success tracking-widest uppercase mb-6 flex items-center gap-2 drop-shadow-[0_0_5px_rgba(16,185,129,0.3)]">
                                <CheckCircle2 size={16} /> Strategic Action Items
                            </h4>
                            <ol className="space-y-3 list-decimal list-outside text-sm text-slate-200 ml-4">
                                {summary.recommended_actions?.map((act, i) => (
                                    <li key={i} className="pl-1 mb-4 leading-relaxed marker:font-bold marker:text-success">
                                        <span>{act}</span>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    </div>
                </div>
            )}

            {/* --- SECTION 2: AI ACTION TICKETS --- */}
            <div className="flex flex-col gap-6 mt-2">
                 <h3 className="text-sm font-bold tracking-widest text-muted uppercase pl-1 border-b border-gray-800 pb-3 flex justify-between items-center">
                    Automated Jira Payload Export Queue
                 </h3>
                 
                 <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {sortedTickets.map((ticket, idx) => {
                        const isP1 = ticket.priority === 'P1';
                        const isP2 = ticket.priority === 'P2';
                        const stripColor = isP1 ? 'bg-danger' : isP2 ? 'bg-warning' : 'bg-accent';
                        const badgeGlow = isP1 ? 'shadow-[0_0_20px_rgba(239,68,68,0.15)] border-danger/30' : 'border-gray-800';
                        
                        return (
                            <div key={idx} className={`bg-card rounded-2xl border flex overflow-hidden shadow-xl transition-all duration-300 hover:-translate-y-1 ${badgeGlow}`}>
                                <div className={`w-2.5 shrink-0 ${stripColor}`}></div>
                                <div className="p-6 flex-1 flex flex-col relative">
                                    
                                    {/* Top Row Categories */}
                                    <div className="flex items-start justify-between mb-5">
                                        <div className="flex flex-wrap gap-2">
                                            <span className={`text-[10px] font-bold tracking-widest px-2.5 py-1 rounded-md uppercase border shadow-sm ${
                                                isP1 ? 'bg-danger/20 text-danger border-danger/40' : 
                                                isP2 ? 'bg-warning/20 text-warning border-warning/40' : 
                                                'bg-accent/10 border-accent/30 text-accent'
                                            }`}>
                                                {ticket.priority} SEVERITY
                                            </span>
                                            <span className="text-[10px] font-bold tracking-widest px-2.5 py-1 rounded-md bg-surface text-slate-300 border border-gray-700 uppercase">
                                                {ticket.issue_type}
                                            </span>
                                            <span className="text-[10px] font-bold tracking-widest px-2.5 py-1 rounded-md bg-surface text-slate-400 border border-gray-700 uppercase flex items-center gap-1">
                                                <AlertCircle size={10} className={isP1 ? 'text-danger' : ''}/> {ticket.affected_region}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Dynamic Texts */}
                                    <h4 className="text-xl font-heading font-bold text-white tracking-wide mb-3 pr-4">
                                        {ticket.ticket_title}
                                    </h4>
                                    
                                    <p className="text-slate-300 text-sm mb-5 leading-relaxed bg-surface/80 p-4 rounded-xl border border-gray-800 shadow-inner">
                                        <span className="text-xs font-bold text-muted uppercase block mb-1">PROPOSED DEPLOYMENT:</span>
                                        {ticket.ticket_description}
                                    </p>
                                    
                                    <p className="text-sm text-slate-400 leading-relaxed mb-6 border-l-2 border-gray-700 pl-4 py-1">
                                        <span className="font-bold text-slate-200">AI Root Cause Inference:</span> {ticket.root_cause}
                                    </p>

                                    {/* Ground Evidence Strip */}
                                    <div className="flex items-center justify-between mt-auto border-t border-gray-800 pt-5">
                                        <div className="flex items-center gap-2 max-w-[70%]">
                                            <FileText size={16} className="text-muted/60 shrink-0"/>
                                            <span className="text-xs text-muted/60 truncate font-mono">
                                                Support Block: {ticket.supporting_evidence}
                                            </span>
                                        </div>
                                        
                                        <button 
                                            onClick={() => handleCopy(ticket)}
                                            className="px-4 py-2 bg-surface hover:bg-gray-800 border border-gray-700 text-slate-200 text-xs font-bold tracking-widest uppercase rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap shadow-md focus:ring-1 focus:ring-accent"
                                        >
                                            {copiedContent === ticket.ticket_title ? (
                                                <><CheckCircle2 size={14} className="text-success" /> Copied</>
                                            ) : (
                                                <><CopyIcon size={14} className="text-accent" /> Copy</>
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                 </div>
            </div>

            {/* --- SECTION 3: ISSUE TOPOGRAPHY TABLE --- */}
            <div className="bg-card rounded-3xl border border-gray-800 p-8 shadow-xl w-full overflow-hidden mt-4">
                <h3 className="text-md font-heading font-bold mb-8 tracking-widest text-muted uppercase">Issue Tracking Topography by Geographic Sector</h3>
                
                <div className="overflow-x-auto w-full pb-4">
                    <table className="w-full text-left border-collapse min-w-[700px]">
                        <thead>
                            <tr>
                                <th className="p-4 border-b border-gray-700 bg-surface text-accent text-xs tracking-widest uppercase font-bold rounded-tl-2xl w-1/4">
                                    Geographic Region
                                </th>
                                {sortedIssues.map(iss => (
                                    <th key={iss} className="p-4 border-b border-gray-700 bg-surface text-slate-300 text-xs font-bold tracking-widest uppercase whitespace-nowrap">
                                        {iss.replace(/_/g, ' ')}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {regions.length > 0 ? regions.map((loc) => (
                                <tr key={loc} className="group hover:bg-surface/50 transition-colors">
                                    <td className="p-4 border-b border-gray-800/60 bg-card text-white font-bold uppercase tracking-wider text-sm whitespace-nowrap border-r border-gray-800/30">
                                        {loc}
                                    </td>
                                    {sortedIssues.map(iss => {
                                        const count = matrix[loc][iss] || 0;
                                        const isMax = count > 0 && count === maxPerColumn[iss];
                                        
                                        return (
                                            <td key={iss} className="p-3 border-b border-gray-800/60 text-center">
                                                <div className={`w-full h-12 rounded-xl flex items-center justify-center transition-all px-2 ${
                                                    isMax 
                                                      ? 'bg-danger/20 border border-danger/40 text-danger font-bold text-lg shadow-[0_0_15px_rgba(239,68,68,0.2)]' 
                                                      : count > 0 
                                                        ? 'bg-surface border border-gray-800 text-slate-300 text-md font-medium' 
                                                        : 'bg-transparent text-muted/20 font-light'
                                                }`}>
                                                    {count > 0 ? (
                                                        <span className="flex items-center gap-1.5">
                                                            {count} {isMax && <AlertTriangle size={14} className="text-danger drop-shadow-lg" />}
                                                        </span>
                                                    ) : '-'}
                                                </div>
                                            </td>
                                        );
                                    })}
                                </tr>
                            )) : (
                                <tr>
                                    <td colSpan={sortedIssues.length + 1} className="p-12 text-center text-muted font-medium text-lg border-b border-gray-800">
                                        No geographic NLP correlates tracked. Ensure raw dataset correctly interpolates Named Entities.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

        </div>
    );
};

export default RootCause;
