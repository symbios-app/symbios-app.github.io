import { Route, Routes, useLocation } from 'react-router';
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
          <Route path="/gebieden" element={<Building page="areas" />} />
          <Route path="/vergelijken" element={<Building page="compare" />} />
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
