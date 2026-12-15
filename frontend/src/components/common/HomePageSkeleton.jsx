import { GuestHomeSkeleton, LearnerHomeSkeleton } from './Skeletons';

export default function HomePageSkeleton({ isAuthenticated = false }) {
  return isAuthenticated ? <LearnerHomeSkeleton /> : <GuestHomeSkeleton />;
}
