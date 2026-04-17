import { create } from 'zustand';

const useStore = create((set) => ({
  reviews: [],
  analyzed: [],
  trends: [],
  rootcause: [],
  summary: null,
  isLoading: false,
  currentStep: 'Upload', 

  setReviews: (reviews) => set({ reviews }),
  setAnalyzed: (analyzed) => set({ analyzed }),
  setTrends: (trends) => set({ trends }),
  setRootCause: (rootcause) => set({ rootcause }),
  setSummary: (summary) => set({ summary }),
  setIsLoading: (isLoading) => set({ isLoading }),
  setCurrentStep: (step) => set({ currentStep: step }),
  
  clearAll: () => set({
    reviews: [],
    analyzed: [],
    trends: [],
    rootcause: [],
    summary: null,
    currentStep: 'Upload'
  })
}));

export default useStore;
