// Teacher pages need a teacher account. A guest is asked to sign in as a
// teacher; a learner who lands here is sent Home.
import { Navigate } from 'react-router-dom';
import ProtectedRoute from '../../components/auth/ProtectedRoute';
import { useAuth } from '../../hooks/useAuth';
import { canAccessTeacherInterface } from '../../utils/interfaceAccess';

export default function TeacherRoute({ children }) {
  const { user, isAuthenticated } = useAuth();
  if (isAuthenticated && user && !canAccessTeacherInterface(user)) return <Navigate to="/" replace />;
  return (
    <ProtectedRoute feature="Teacher pages" message="Sign in with your teacher account to open this.">
      {children}
    </ProtectedRoute>
  );
}
