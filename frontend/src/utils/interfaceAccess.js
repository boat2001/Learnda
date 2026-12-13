export const canSwitchInterfaces = (user) => user?.role === 'admin' && Boolean(user?.is_superadmin);

export const canAccessTeacherInterface = (user) => user?.role === 'lecturer' || canSwitchInterfaces(user);
