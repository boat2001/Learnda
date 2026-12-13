import { create } from 'zustand';

// A display choice only. Server permissions always use the real account role.
export const useInterfaceStore = create((set) => ({
  views: {},
  setView: (userId, view) => {
    if (!userId || !['student', 'teacher'].includes(view)) return;
    set((state) => ({ views: { ...state.views, [userId]: view } }));
  },
}));
