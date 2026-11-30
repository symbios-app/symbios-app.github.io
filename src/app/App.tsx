import { Route, Routes, useLocation } from 'react-router';
import Dashboard from '../features/dashboard/Dashboard';
import Explore from '../features/explore/Explore';
import Compare from '../features/compare/Compare';
import Components from '../features/developers/Components';
import Developers from '../features/developers/Developers';
import Home from '../features/home/Home';
import { Building, NotFound } from '../features/misc/Placeholders';
import CrashBoundary from './CrashBoundary';
import Layout from './Layout';

export default function App() {
  const { pathname } = useLocation();
  return (
    <Layout>
      <CrashBoundary key={pathname}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/gebieden" element={<Explore />} />
          <Route path="/gebieden/:ref" element={<Dashboard />} />
          <Route path="/vergelijken" element={<Compare />} />
          <Route path="/mijn" element={<Building page="mine" />} />
          <Route path="/methodologie" element={<Building page="methodology" />} />
          <Route path="/developers" element={<Developers />} />
          <Route path="/developers/componenten" element={<Components />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </CrashBoundary>
    </Layout>
  );
}
