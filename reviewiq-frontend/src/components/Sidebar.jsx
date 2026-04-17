import React from 'react';
import useStore from '../store/useStore';
import { Upload, LayoutDashboard, TrendingUp, AlertTriangle, Search } from 'lucide-react';

const Sidebar = () => {
    const { currentStep, setCurrentStep } = useStore();

    const navItems = [
        { name: 'Upload', icon: Upload },
        { name: 'Dashboard', icon: LayoutDashboard },
        { name: 'Trends', icon: TrendingUp },
        { name: 'Root Cause', icon: AlertTriangle },
        { name: 'Explorer', icon: Search }
    ];

    return (
        <div className="w-64 bg-surface h-full flex flex-col pt-8 pb-4 shadow-xl border-r border-gray-800">
            <div className="px-6 mb-10">
                <h1 className="text-2xl font-heading font-bold text-white tracking-widest uppercase">
                    Review<span className="text-accent">IQ</span>
                </h1>
            </div>

            <nav className="flex-1 flex flex-col gap-2">
                {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentStep === item.name;

                    return (
                        <button
                            key={item.name}
                            onClick={() => setCurrentStep(item.name)}
                            className={`flex items-center gap-3 px-6 py-4 mx-2 rounded-lg transition-all duration-300 font-medium ${
                                isActive
                                    ? 'bg-card text-accent border-l-4 border-accent shadow-lg'
                                    : 'text-muted border-l-4 border-transparent hover:text-white hover:bg-card/50'
                            }`}
                        >
                            <Icon size={20} className={isActive ? 'text-accent' : 'text-muted'} />
                            <span>{item.name}</span>
                        </button>
                    );
                })}
            </nav>
        </div>
    );
};

export default Sidebar;
