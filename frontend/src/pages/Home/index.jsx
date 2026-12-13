// Home: a landing page for guests, a "today" page for learners.
import { useAuth } from '../../hooks/useAuth';
import HomePageSkeleton from '../../components/common/HomePageSkeleton';
import GuestHome from './GuestHome';
import LearnerHome from './LearnerHome';
import TeacherHome from '../Teach/TeacherHome';
import { isTeacher } from '../../components/layout/navItems';
import './Home.css';

export default function Home() {
  const { user, isAuthenticated, loading, hasChecked } = useAuth();

  // Avoid flashing the marketing page at a returning learner while the
  // session is still being checked.
  if (!hasChecked && loading) {
    return <HomePageSkeleton isAuthenticated={Boolean(user)} />;
  }

  if (isAuthenticated && user && isTeacher(user)) return <TeacherHome user={user} />;
  return isAuthenticated && user ? <LearnerHome user={user} /> : <GuestHome />;
}
