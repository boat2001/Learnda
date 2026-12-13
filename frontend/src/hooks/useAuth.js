import { useEffect, useMemo } from 'react';
import { useInterfaceStore } from '../store/interfaceStore';
import { canSwitchInterfaces } from '../utils/interfaceAccess';
import { useAuthStore } from '../store/authStore';
import { getNextOnboardingStep, isOnboardingComplete } from '../utils/onboarding';

export function useAuth() {
  const {
    user,
    isAuthenticated,
    nextStep,
    loading,
    error,
    login,
    forgotPasswordOtp,
    resetPasswordWithOtp,
    loginWithGoogle,
    register,
    resendRegisterOtp,
    verifyRegisterOtp,
    logout,
    updateUser,
    refreshToken,
    checkAuth,
    clearError,
    hasRole,
    hasAnyRole,
    isAdmin,
    isContributor,
    isLecturer,
    initializeFromStorage,
    hasChecked,
  } = useAuthStore();

  const interfaceView = useInterfaceStore((state) => state.views[user?.id] || 'student');
  const displayUser = useMemo(() => canSwitchInterfaces(user) ? { ...user, interface_view: interfaceView } : user, [user, interfaceView]);

  const currentPlan = user?.subscription?.plan || null;
  const derivedNextStep = nextStep || getNextOnboardingStep(user);

  useEffect(() => {
    if (!user && !isAuthenticated) {
      initializeFromStorage();
    }
  }, [user, isAuthenticated, initializeFromStorage]);

  useEffect(() => {
    if (!hasChecked) {
      checkAuth();
    }
  }, [checkAuth, hasChecked]);

  return {
    user: displayUser,
    isAuthenticated,
    nextStep: derivedNextStep,
    onboardingComplete: isOnboardingComplete(user),
    hasChecked,
    loading,
    error,
    login,
    forgotPasswordOtp,
    resetPasswordWithOtp,
    loginWithGoogle,
    register,
    resendRegisterOtp,
    verifyRegisterOtp,
    logout,
    updateUser,
    refreshToken,
    checkAuth,
    clearError,
    hasRole,
    hasAnyRole,
    isAdmin,
    isContributor,
    isLecturer,
    currentPlan,
  };
}
