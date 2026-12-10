import { Navigate, useLocation, useParams } from 'react-router-dom';
import { legacyResourcePath } from './collections';

export default function LegacyResourceRedirect() {
  const { category } = useParams();
  const { search, hash } = useLocation();
  return <Navigate to={`${legacyResourcePath(category)}${search}${hash}`} replace />;
}
