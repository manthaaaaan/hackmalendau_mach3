import React, { useEffect, useState } from 'react';
import useStore from '../store/useStore';
import client from '../api/client';
import { 
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine 
} from 'recharts';
import { AlertOctagon, TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp, Quote, Activity } from 'lucide-react';

const Trends = () => {
    const { trends, setTrends } = useStore();
    const [loading, setLoading] = useState(false);
    const [expandedPanels, setExpandedPanels] = useState({});

    // Fetch entirely from API on mount to guarantee fresh chronology
    useEffect(() => {
        setLoading(true);
        client.get('/api/trends')
            .then(res => {
                setTrends(res.data);
                setLoading(false);
            })
            .catch(err => {
                console.error("Trends Fetch Error", err);
                setLoading(false);
            });
    }, [setTrends]);

    const togglePanel = (issue) => {
        setExpandedPanels(prev => ({...prev, [issue]: !prev[issue]}));
    };

    if (loading && trends.length === 0) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center animate-pulse">
                <Activity size={48} className="text-accent/50 mb-4 animate-bounce" />
                <p className="text-xl font-heading text-slate-300 tracking-widest uppercase">Calculating Chronological Shifts</p>
            </div>
        );
    }

    if (!loading && trends.length === 0) {
        return (
            <div className="w-full h-full flex items-center justify-center fade-in">
                <p className="text-lg text-muted font-medium">No chronological trend data mapped. Ensure valid raw `.csv` timeline ingestion.</p>
            </div>
        );
    }

    // Parse logic bridging API output mapping to native Recharts axes
    const chartDataMap = {};
    trends.forEach(t => {
        t.windows?.forEach(w => {
            if (!chartDataMap[w.index]) chartDataMap[w.index] = { name: `W${w.index}` };
            chartDataMap[w.index][t.issue] = w.pct;
            chartDataMap[w.index][`${t.issue}_count`] = w.count;
        });
    });
    
    // Sort mapped arrays explicitly so W1 renders before W2 always
    const chartData = Object.values(chartDataMap).sort((a,b) => {
        const aNum = parseInt(a.name.replace('W',''));
        const bNum = parseInt(b.name.replace('W',''));
        return aNum - bNum;
    });

    const emergingTrends = trends.filter(t => t.trend_type === 'EMERGING_ISSUE');

    // Granular tooltip breakdown required by specification
    const CustomTooltip = ({ active, payload, label }) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-surface border border-gray-700 p-4 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
                    <p className="font-bold text-white mb-3 text-sm tracking-widest uppercase border-b border-gray-800 pb-2">{label} Interval</p>
                    <div className="space-y-3">
                        {payload.map(p => {
                            const count = p.payload[`${p.dataKey}_count`] || 0;
                            return (
                                <div key={p.dataKey} className="flex flex-col">
                                    <div className="flex items-center gap-2">
                                        <div className="w-3 h-3 rounded-full shadow-lg" style={{ backgroundColor: p.color }}></div>
                                        <span className="text-sm font-bold truncate max-w-[200px]" style={{ color: p.color }}>
                                            {p.dataKey.replace(/_/g, ' ')}
                                        </span>
                                    </div>
                                    <span className="text-slate-300 text-xs ml-5 font-mono">
                                        {p.value.toFixed(1)}% <span className="text-muted tracking-widest ml-1">(N={count})</span>
                                    </span>
                                </div>
                            )
                        })}
                    </div>
                </div>
            );
        }
        return null;
    };

    return (
        <div className="w-full h-full pb-10 animate-in fade-in flex flex-col gap-8">
            <div className="flex items-end justify-between">
                <div>
                    <h2 className="text-3xl font-heading font-bold text-white tracking-widest flex items-center gap-3">
                        <TrendingUp size={28} className="text-accent" />
                        Chronological Trajectories
                    </h2>
                    <p className="text-muted mt-2 tracking-wide">Tracking dynamic issue shifting arrays mapped across isolated sliding bounds.</p>
                </div>
            </div>

            {/* --- SECTION 1: ALERT BANNERS --- */}
            {emergingTrends.length > 0 && (
                <div className="flex flex-col gap-4">
                    <h3 className="text-xs font-bold text-danger tracking-widest uppercase bg-danger/10 w-fit px-3 py-1 rounded border border-danger/20">Critical Active Flags</h3>
                    {emergingTrends.map(t => {
                        const isExpanded = expandedPanels[t.issue];
                        return (
                            <div key={t.issue} className="bg-danger/10 border border-danger/40 rounded-2xl overflow-hidden transition-all shadow-[0_0_15px_rgba(239,68,68,0.1)]">
                                <div 
                                    onClick={() => togglePanel(t.issue)}
                                    className="p-5 flex items-center justify-between cursor-pointer hover:bg-danger/5 transition-colors"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="bg-danger/20 p-2 rounded-full animate-pulse">
                                            <AlertOctagon size={24} className="text-danger" />
                                        </div>
                                        <h4 className="text-lg font-bold text-white tracking-wide">
                                            ⚠ EMERGING ISSUE: <span className="text-danger">{t.issue.toUpperCase()}</span> — up {t.delta_pct}% in recent bounds
                                        </h4>
                                    </div>
                                    <div className="text-danger p-1 bg-danger/10 rounded border border-danger/20">
                                        {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                                    </div>
                                </div>
                                
                                {isExpanded && t.sample_reviews && t.sample_reviews.length > 0 && (
                                    <div className="p-6 pt-0 animate-in slide-in-from-top-2">
                                        <div className="border-t border-danger/20 pt-4 mt-2">
                                            <p className="text-xs font-bold text-danger/80 tracking-widest uppercase mb-4">Literal Verified Excerpts</p>
                                            <div className="grid gap-3">
                                                {t.sample_reviews.map((txt, idx) => (
                                                    <div key={idx} className="bg-surface/50 border border-danger/20 p-4 rounded-xl flex gap-3">
                                                        <Quote size={16} className="text-danger/40 flex-shrink-0 mt-1" />
                                                        <p className="text-sm text-slate-200 leading-relaxed italic">{txt}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* --- SECTION 2: LINE CHART --- */}
            <div className="bg-card rounded-3xl border border-gray-800 p-8 shadow-xl flex flex-col h-[500px]">
                <h3 className="text-md font-heading font-bold mb-6 tracking-widest text-muted uppercase border-b border-gray-800 pb-4 flex justify-between">
                    <span>Issue Density Velocity Analysis</span>
                    <span className="text-xs bg-surface px-3 py-1 rounded text-slate-300 font-mono flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-accent inline-block"></span> Step=25
                    </span>
                </h3>
                
                <div className="flex-1 relative mt-2 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                            <XAxis 
                                dataKey="name" 
                                stroke="#475569" 
                                tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 500 }} 
                                tickMargin={10} 
                            />
                            <YAxis 
                                stroke="#475569" 
                                tick={{ fill: '#94a3b8', fontSize: 12 }} 
                                tickFormatter={(val) => `${val}%`}
                            />
                            <Tooltip content={<CustomTooltip />} />
                            
                            <Legend 
                                wrapperStyle={{ paddingTop: '20px' }}
                                iconType="circle"
                            />
                            
                            {/* Strictly configured Threshold line from prompt */}
                            <ReferenceLine 
                                y={20} 
                                label={{ position: 'top', value: '⚠ Alert Threshold', fill: '#ef4444', fontSize: '11px', fontWeight: 'bold', tracking: 'widest' }} 
                                stroke="#ef4444" 
                                strokeDasharray="3 3" 
                                strokeWidth={1}
                            />
                            
                            {trends.map(t => {
                                const isEmerging = t.trend_type === 'EMERGING_ISSUE';
                                return (
                                    <Line 
                                        key={t.issue}
                                        type="monotone" 
                                        dataKey={t.issue} 
                                        name={t.issue.toUpperCase()}
                                        stroke={isEmerging ? '#ef4444' : '#00d4ff'} 
                                        strokeWidth={isEmerging ? 4 : 2}
                                        dot={{ r: 4, strokeWidth: 2, fill: '#1a2235' }}
                                        activeDot={{ r: 7, strokeWidth: 0, fill: isEmerging ? '#ef4444' : '#00d4ff' }} 
                                        className={isEmerging ? 'drop-shadow-[0_0_8px_rgba(239,68,68,0.6)]' : 'drop-shadow-[0_0_5px_rgba(0,212,255,0.3)]'}
                                    />
                                );
                            })}
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* --- SECTION 3: SUMMARY CARDS --- */}
            <div>
                <h3 className="text-xs font-bold text-muted tracking-widest uppercase mb-4 pl-1">Diagnostic Breakdown Reference</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {trends.map(t => {
                        const isEmerging = t.trend_type === 'EMERGING_ISSUE';
                        const isAnomaly = t.trend_type === 'ANOMALY';
                        const delta = t.delta_pct || 0;
                        const sampleCount = t.sample_reviews ? t.sample_reviews.length : 0;
                        
                        let IconBadge, deltaText, deltaColor, badgeBg, badgeText;

                        if (isEmerging) {
                            IconBadge = TrendingUp;
                            deltaText = `↑ ${delta}% surge`;
                            deltaColor = 'text-danger font-bold';
                            badgeBg = 'bg-danger/20 border-danger/40';
                            badgeText = 'text-danger';
                        } else if (isAnomaly) {
                            IconBadge = TrendingDown;
                            deltaText = `↓ ${Math.abs(delta)}% collapse`;
                            deltaColor = 'text-success font-bold';
                            badgeBg = 'bg-success/20 border-success/40';
                            badgeText = 'text-success';
                        } else {
                            IconBadge = Minus;
                            deltaText = `→ tracking stable (${delta > 0 ? '+' : ''}${delta}%)`;
                            deltaColor = 'text-muted';
                            badgeBg = 'bg-surface border-gray-700';
                            badgeText = 'text-muted';
                        }

                        return (
                            <div key={t.issue} className="bg-card border border-gray-800 p-5 rounded-2xl flex flex-col gap-4 shadow-lg hover:border-gray-600 transition-colors">
                                <div className="flex justify-between items-start">
                                    <h4 className="font-bold text-white tracking-wide uppercase text-sm truncate pr-4">{t.issue}</h4>
                                    <span className={`text-[10px] uppercase tracking-widest px-2 py-1 border rounded-md font-bold shrink-0 ${badgeBg} ${badgeText}`}>
                                        {t.trend_type.replace('_', ' ')}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between mt-auto">
                                    <div className={`flex items-center gap-2 ${deltaColor}`}>
                                        <IconBadge size={16} />
                                        <span className="text-sm">{deltaText}</span>
                                    </div>
                                    
                                    {sampleCount > 0 && (
                                        <div className="text-xs text-muted flex items-center gap-1 font-mono bg-surface px-2 py-1 rounded">
                                            <Quote size={10} /> {sampleCount} tracked
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};

export default Trends;
