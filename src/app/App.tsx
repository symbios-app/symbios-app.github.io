import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import Home from '../features/home/Home';
import { NotFound } from '../features/misc/NotFound';
import { Loading } from '../ui/components';
import CrashBoundary from './CrashBoundary';
import Layout from './Layout';

const Explore = lazy(() => import('../features/explore/Explore'));
const Dashboard = lazy(() => import('../features/dashboard/Dashboard'));
const Report = lazy(() => import('../features/report/Report'));
const Compare = lazy(() => import('../features/compare/Compare'));
const Mine = lazy(() => import('../features/mine/Mine'));
const SettingsPage = lazy(() => import('../features/settings/Settings'));
const SignIn = lazy(() => import('../features/account/SignIn'));
const AuthReturn = lazy(() => import('../features/account/SignIn').then((mod) => ({ default: mod.AuthReturn })));
const JoinGroup = lazy(() => import('../features/account/SignIn').then((mod) => ({ default: mod.JoinGroup })));
const Sources = lazy(() => import('../features/about/Sources'));
const Developers = lazy(() => import('../features/developers/Developers'));
const Components = lazy(() => import('../features/developers/Components'));
const Changelogs = lazy(() => import('../features/developers/Changelogs'));
const Docs = lazy(() => import('../features/docs/Docs'));
const Admin = lazy(() => import('../features/admin/Admin'));
const HowItWorks = lazy(() => import('../features/howto/HowItWorks'));
const ToolPage = lazy(() => import('../features/tools/ToolPage'));

export default function App() {
  const { pathname } = useLocation();
  return (
    <Layout>
      <CrashBoundary key={pathname}>
        <Suspense fallback={<Loading lines={6} />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/gebieden" element={<Explore />} />
            <Route path="/gebieden/:ref" element={<Dashboard />} />
            <Route path="/gebieden/:ref/rapport" element={<Report />} />
            <Route path="/vergelijken" element={<Compare />} />
            <Route path="/mijn" element={<Mine />} />
            <Route path="/instellingen" element={<SettingsPage />} />
            <Route path="/inloggen" element={<SignIn />} />
            <Route path="/auth/terug" element={<AuthReturn />} />
            <Route path="/groep/:code" element={<JoinGroup />} />
            <Route path="/hoe-werkt-het" element={<HowItWorks />} />
            <Route path="/tools/:tool" element={<ToolPage />} />
            <Route path="/bronnen" element={<Sources />} />
            {/* Oud adres: de pagina heette Methodologie. */}
            <Route path="/methodologie" element={<Navigate to="/bronnen" replace />} />
            <Route path="/documentatie" element={<Docs />} />
            <Route path="/documentatie/:page" element={<Docs />} />
            <Route path="/developers" element={<Developers />} />
            <Route path="/developers/componenten" element={<Components />} />
            <Route path="/developers/changelogs" element={<Changelogs />} />
            <Route path="/beheer" element={<Admin />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </CrashBoundary>
    </Layout>
  );
}
