import React, { useEffect } from 'react';
import useStore from '../store/useStore';
import client from '../api/client';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Database, AlertTriangle, Copy, Target, MapPin, UploadCloud } from 'lucide-react';

const Dashboard = () => {
    const { reviews, analyzed, trends, setTrends, setCurrentStep } = useStore();

    useEffect(() => {
        if (analyzed.length > 0 && trends.length === 0) {
            client.get('/api/trends')
                .then(res => setTrends(res.data))
                .catch(err => console.error("Failed to load trends", err));
        }
    }, [analyzed, trends.length, setTrends]);

    if (analyzed.length === 0 && reviews.length === 0) {
        return (
            <div className="h-full flex flex-col items-center justify-center animate-in fade-in duration-500">
                <div className="w-24 h-24 rounded-full bg-surface border border-gray-800 flex items-center justify-center mb-8 shadow-2xl">
                    <UploadCloud size={40} className="text-muted" />
                </div>
                <h2 className="text-4xl font-heading font-bold text-white mb-4">No Data Available</h2>
                <p className="text-muted text-xl mb-10">Upload reviews to seed insights and ML metrics.</p>
                <button 
                  onClick={() => setCurrentStep('Upload')}
                  className="px-10 py-4 bg-accent text-navy font-bold text-lg rounded-2xl hover:shadow-[0_0_30px_rgba(0,212,255,0.4)] transition-all transform hover:-translate-y-1"
                >
                    Return to Upload Phase 
                </button>
            </div>
        );
    }

    // --- KPI CALCS ---
    const totalReviews = reviews.length;
    const bots = reviews.filter(r => r.is_bot).length;
    const duplicates = reviews.filter(r => r.is_duplicate).length;
    const issuesDetected = analyzed.filter(a => a.primary_issue).length;
    
    const regionsSet = new Set();
    analyzed.forEach(a => {
        if (a.primary_location) regionsSet.add(a.primary_location);
        if (a.locations) a.locations.forEach(l => regionsSet.add(l));
    });
    const regionsFound = regionsSet.size;

    const KpiCard = ({ title, value, icon: Icon, isDanger }) => (
        <div className="bg-card p-6 rounded-3xl border border-gray-800 flex flex-col gap-5 relative overflow-hidden group shadow-lg hover:border-accent/40 transition-colors">
            {isDanger && value > 0 && (
                <div className="absolute top-0 right-0 w-16 h-16 bg-danger/10 flex items-start justify-end p-2 rounded-bl-full">
                    <div className="w-2 h-2 rounded-full bg-danger animate-pulse mt-1 mr-1 shadow-[0_0_10px_rgba(239,68,68,1)]"></div>
                </div>
            )}
            <div className="flex justify-between items-start">
                <p className="text-muted text-sm font-bold tracking-widest uppercase">{title}</p>
                <Icon size={22} className={isDanger && value > 0 ? 'text-danger drop-shadow-[0_0_5px_rgba(239,68,68,0.5)]' : 'text-accent drop-shadow-[0_0_5px_rgba(0,212,255,0.5)]'} />
            </div>
            <p className={`text-4xl font-heading font-black ${isDanger && value > 0 ? 'text-danger' : 'text-white'}`}>
                {value.toLocaleString()}
            </p>
        </div>
    );

    // --- PIE CALCS ---
    let pos = 0, neg = 0, neu = 0, amb = 0;
    analyzed.forEach(a => {
        if (a.is_ambiguous) {
            amb++;
        } else if (a.sentiment_label === 'positive') {
            pos++;
        } else if (a.sentiment_label === 'negative') {
            neg++;
        } else {
            neu++;
        }
    });
    
    // Strict hex compliance with Tailwind template mapping
    const pieData = [
        { name: 'Positive', value: pos, color: '#10b981' }, // success
        { name: 'Negative', value: neg, color: '#ef4444' }, // danger
        { name: 'Neutral', value: neu, color: '#6b7280' },  // muted
        { name: 'Ambiguous', value: amb, color: '#f59e0b' } // warning
    ].filter(d => d.value > 0);

    // --- BAR CALCS ---
    const counts = {};
    analyzed.forEach(a => {
        if (a.primary_issue) {
            counts[a.primary_issue] = (counts[a.primary_issue] || 0) + 1;
        }
    });
    
    const topIssues = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([name, count]) => {
            const trendInfo = trends.find(t => t.issue === name);
            const isEmerging = trendInfo && trendInfo.trend_type === 'EMERGING_ISSUE';
            return { 
                name: name,
                displayName: isEmerging ? `[⚠ EMERGING] ${name}` : name,
                count, 
                isEmerging 
            };
        });

    const PieTooltip = ({ active, payload }) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-surface border border-gray-700 p-4 rounded-xl shadow-2xl">
                    <p className="font-bold text-white mb-2 tracking-wide uppercase text-sm">{payload[0].name}</p>
                    <p className="text-accent text-lg font-bold">{payload[0].value.toLocaleString()} reviews</p>
                </div>
            );
        }
        return null;
    };

    const BarTooltip = ({ active, payload }) => {
        if (active && payload && payload.length) {
            const data = payload[0].payload;
            return (
                <div className="bg-surface border border-gray-700 p-4 rounded-xl shadow-2xl">
                    <p className="font-bold text-white mb-1 uppercase tracking-wider text-sm">{data.name}</p>
                    <p className="text-slate-300 mb-2 font-mono">{data.count.toLocaleString()} occurrences</p>
                    {data.isEmerging && (
                        <p className="text-danger text-xs font-black tracking-widest bg-danger/20 px-2 py-1.5 rounded inline-block border border-danger/40 uppercase shadow-[0_0_10px_rgba(239,68,68,0.2)]">
                            ⚠ EMERGING PRIORITY
                        </p>
                    )}
                </div>
            );
        }
        return null;
    };

    // --- TABLE CALCS ---
    const reviewMap = {};
    reviews.forEach(r => {
        if (r.review_id) reviewMap[r.review_id] = r;
    });
    
    const matrix = {};
    const allTableIssues = new Set();
    
    // Purge duplicates/bots from table correlation accuracy
    analyzed.forEach(a => {
        const rid = a.review_id;
        const issue = a.primary_issue;
        const rev = reviewMap[rid];
        
        if (rev && !rev.is_duplicate && !rev.is_bot && issue) {
            const cat = rev.product_category || 'Unknown';
            if (!matrix[cat]) matrix[cat] = {};
            matrix[cat][issue] = (matrix[cat][issue] || 0) + 1;
            allTableIssues.add(issue);
        }
    });

    let maxCrossCount = 1;
    Object.values(matrix).forEach(catObj => {
        Object.values(catObj).forEach(val => {
            if (val > maxCrossCount) maxCrossCount = val;
        });
    });

    const getCellColor = (count) => {
        if (!count || count === 0) return 'bg-surface text-muted/30'; 
        const ratio = count / maxCrossCount;
        if (ratio < 0.3) return 'bg-accent/10 border border-accent/30 text-accent font-bold';
        if (ratio < 0.7) return 'bg-warning/20 border border-warning/40 text-warning font-bold shadow-[inset_0_0_10px_rgba(245,158,11,0.1)]';
        return 'bg-danger/20 border border-danger/50 text-danger font-bold relative shadow-[0_0_15px_rgba(239,68,68,0.3)] animate-pulse';
    };

    const categories = Object.keys(matrix).sort();
    const sortedIssues = Array.from(allTableIssues).sort();

    return (
        <div className="w-full h-full pb-10 animate-in fade-in flex flex-col gap-8">
            <div className="flex items-end justify-between">
                <div>
                    <h2 className="text-3xl font-heading font-bold text-white tracking-wider flex items-center gap-3">
                        <Database size={28} className="text-accent" />
                        Live Dashboard Insight
                    </h2>
                    <p className="text-muted mt-2 tracking-wide">Macro-analytical view mapping all ingested and evaluated arrays.</p>
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-5">
                <KpiCard title="Total Reviews" value={totalReviews} icon={Database} />
                <KpiCard title="Bots Masked" value={bots} icon={AlertTriangle} isDanger={true} />
                <KpiCard title="Dupes Masked" value={duplicates} icon={Copy} isDanger={true} />
                <KpiCard title="Issues Verified" value={issuesDetected} icon={Target} />
                <KpiCard title="Regions Traced" value={regionsFound} icon={MapPin} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-card rounded-3xl border border-gray-800 p-8 shadow-xl flex flex-col h-[420px]">
                    <h3 className="text-md font-heading font-bold mb-4 tracking-widest text-muted uppercase border-b border-gray-800 pb-4">
                        Aggregate Sentiment Distribution
                    </h3>
                    <div className="flex-1 relative mt-4">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie 
                                    data={pieData} 
                                    cx="50%" 
                                    cy="45%" 
                                    innerRadius={80}
                                    outerRadius={120} 
                                    paddingAngle={6}
                                    stroke="transparent"
                                    dataKey="value"
                                >
                                    {pieData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} className="drop-shadow-lg outline-none hover:opacity-80 transition-opacity" />
                                    ))}
                                </Pie>
                                <Tooltip content={<PieTooltip />} cursor={{fill: 'transparent'}}/>
                            </PieChart>
                        </ResponsiveContainer>
                        
                        <div className="absolute bottom-0 left-0 w-full flex justify-center gap-8 flex-wrap">
                            {pieData.map(d => (
                                <div key={d.name} className="flex items-center gap-3 bg-surface px-4 py-2 rounded-full border border-gray-800">
                                    <div className="w-3 h-3 rounded-full shadow-lg" style={{ backgroundColor: d.color }}></div>
                                    <span className="text-sm font-bold text-slate-200 tracking-wider">
                                        {d.name.toUpperCase()} <span className="text-muted font-normal ml-1">({((d.value/totalReviews)*100).toFixed(0)}%)</span>
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="bg-card rounded-3xl border border-gray-800 p-8 shadow-xl flex flex-col h-[420px]">
                    <h3 className="text-md font-heading font-bold mb-6 tracking-widest text-muted uppercase border-b border-gray-800 pb-4">
                        Top Incident Trajectories
                    </h3>
                    <div className="flex-1 min-h-0 relative">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart layout="vertical" data={topIssues} margin={{ top: 0, right: 30, left: 30, bottom: 0 }}>
                                <XAxis type="number" hide />
                                <YAxis 
                                    dataKey="displayName" 
                                    type="category" 
                                    width={200} 
                                    axisLine={false} 
                                    tickLine={false} 
                                    tick={{ fill: '#e2e8f0', fontSize: 13, fontWeight: 500 }} 
                                />
                                <Tooltip cursor={{fill: '#111827'}} content={<BarTooltip />} />
                                <Bar dataKey="count" radius={[0, 8, 8, 0]} barSize={28}>
                                    {topIssues.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.isEmerging ? '#ef4444' : '#00d4ff'} className="transition-all hover:opacity-80"/>
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            <div className="bg-card rounded-3xl border border-gray-800 p-8 shadow-xl w-full overflow-hidden mt-2">
                <h3 className="text-md font-heading font-bold mb-8 tracking-widest text-muted uppercase">Issue Clustering Density by Product Taxonomy</h3>
                
                <div className="overflow-x-auto w-full pb-4">
                    <table className="w-full text-left border-collapse min-w-[900px]">
                        <thead>
                            <tr>
                                <th className="p-5 border-b-2 border-gray-700 bg-surface text-accent text-xs tracking-widest uppercase font-bold rounded-tl-2xl w-1/4">
                                    Product Category
                                </th>
                                {sortedIssues.map(iss => (
                                    <th key={iss} className="p-5 border-b-2 border-gray-700 bg-surface text-slate-300 text-xs font-bold tracking-widest uppercase whitespace-nowrap">
                                        {iss.replace(/_/g, ' ')}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {categories.length > 0 ? categories.map((cat, i) => (
                                <tr key={cat} className="group hover:bg-surface/50 transition-colors">
                                    <td className="p-5 border-b border-gray-800 bg-card text-slate-100 font-bold uppercase tracking-wider text-sm">
                                        {cat}
                                    </td>
                                    {sortedIssues.map(iss => {
                                        const count = matrix[cat][iss] || 0;
                                        return (
                                            <td key={iss} className="p-3 border-b border-gray-800">
                                                <div className={`w-full h-12 rounded-xl flex items-center justify-center transition-all ${getCellColor(count)}`}>
                                                    {count > 0 ? count : '-'}
                                                </div>
                                            </td>
                                        );
                                    })}
                                </tr>
                            )) : (
                                <tr>
                                    <td colSpan={sortedIssues.length + 1} className="p-12 text-center text-muted font-medium text-lg">
                                        No linked correlations tracked. Ensure raw `.csv` payload strictly encapsulates mapped `product_category` logic.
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

export default Dashboard;
