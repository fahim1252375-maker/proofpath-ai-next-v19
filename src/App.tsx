import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { lazy, Suspense, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './auth';
import './index.css';

const LandingPage=lazy(()=>import('./components/PublicSite').then(m=>({default:m.LandingPage})));
const PublicHeader=lazy(()=>import('./components/PublicSite').then(m=>({default:m.PublicHeader})));
const PublicFooter=lazy(()=>import('./components/PublicSite').then(m=>({default:m.PublicFooter})));
const ContactPage=lazy(()=>import('./components/PublicSite').then(m=>({default:m.ContactPage})));
const AuthPage=lazy(()=>import('./components/AuthPages').then(m=>({default:m.AuthPage})));
const FeaturePage=lazy(()=>import('./components/FeaturePages').then(m=>({default:m.FeaturePage})));
const AppShell=lazy(()=>import('./components/Workspace').then(m=>({default:m.AppShell})));
const DashboardPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.DashboardPage})));
const OpportunityDetailPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.OpportunityDetailPage})));
const OpportunitiesPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.OpportunitiesPage})));
const ComparePage=lazy(()=>import('./components/Workspace').then(m=>({default:m.ComparePage})));
const CopilotPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.CopilotPage})));
const ApplicationsPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.ApplicationsPage})));
const DeadlinesPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.DeadlinesPage})));
const ProfilePage=lazy(()=>import('./components/Workspace').then(m=>({default:m.ProfilePage})));
const SettingsPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.SettingsPage})));
const AdminPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.AdminPage})));
const AdminContactPage=lazy(()=>import('./components/AdminContactPage'));
const UniversitiesPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.UniversitiesPage})));
const UniversityDetailPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.UniversityDetailPage})));
const ProgramsPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.ProgramsPage})));
const ProgramDetailPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.ProgramDetailPage})));
const AdminCatalogPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.AdminCatalogPage})));
const ScholarshipsPage=lazy(()=>import('./components/ScholarshipPages').then(m=>({default:m.ScholarshipsPage})));
const ScholarshipDetailPage=lazy(()=>import('./components/ScholarshipPages').then(m=>({default:m.ScholarshipDetailPage})));
const AdminScholarshipPage=lazy(()=>import('./components/ScholarshipPages').then(m=>({default:m.AdminScholarshipPage})));
const TestPlannerPage=lazy(()=>import('./components/TestPlanner').then(m=>({default:m.TestPlannerPage})));
const BudgetPlannerPage=lazy(()=>import('./components/BudgetPlanner').then(m=>({default:m.BudgetPlannerPage})));
const ResearchLibraryPage=lazy(()=>import('./components/ResearchPages').then(m=>({default:m.ResearchLibraryPage})));
const SavedSearchesPage=lazy(()=>import('./components/ResearchPages').then(m=>({default:m.SavedSearchesPage})));
const PathfinderPage=lazy(()=>import('./components/Pathfinder').then(m=>({default:m.PathfinderPage})));
const AdminRequirementsPage=lazy(()=>import('./components/AdminRequirementsPage').then(m=>({default:m.AdminRequirementsPage})));
const CatalogueOperationsPage=lazy(()=>import('./components/CatalogueOperationsPage').then(m=>({default:m.CatalogueOperationsPage})));
const CVStudioPage=lazy(()=>import('./components/CVStudio').then(m=>({default:m.CVStudioPage})));
const CVEditorPage=lazy(()=>import('./components/CVStudio').then(m=>({default:m.CVEditorPage})));
const SimpleModulePage=lazy(()=>import('./components/Workspace').then(m=>({default:m.SimpleModulePage})));

const SuspenseView=({children}:{children:ReactNode})=><Suspense fallback={<main className="auth-page"><div className="inline-notice" role="status">Loading ProofPath…</div></main>}>{children}</Suspense>;
function PublicLayout({children}:{children:ReactNode}){return <div className="public-page"><SuspenseView><PublicHeader/></SuspenseView>{children}<SuspenseView><PublicFooter/></SuspenseView></div>}
function Protected(){const {user,loading}=useAuth();if(loading)return <main className="auth-page"><div className="inline-notice" role="status">Restoring your secure session…</div></main>;return user?<SuspenseView><AppShell/></SuspenseView>:<Navigate to="/login" replace/>}
function LoginRedirect({mode}:{mode:'login'|'register'}){const {user,loading}=useAuth();if(loading)return <main className="auth-page"><div className="inline-notice" role="status">Checking your session…</div></main>;return user?<Navigate to="/app" replace/>:<SuspenseView><AuthPage mode={mode}/></SuspenseView>}
function FeatureRoute(){const {slug=''}=useParams();return <SuspenseView><FeaturePage slug={slug}/></SuspenseView>}

function App(){return <BrowserRouter><AuthProvider><Routes>
 <Route path="/" element={<SuspenseView><LandingPage/></SuspenseView>}/>
 <Route path="/contact" element={<PublicLayout><SuspenseView><ContactPage/></SuspenseView></PublicLayout>}/>
 <Route path="/features/:slug" element={<FeatureRoute/>}/>
 <Route path="/login" element={<LoginRedirect mode="login"/>}/>
 <Route path="/register" element={<LoginRedirect mode="register"/>}/>
 <Route path="/privacy" element={<PublicLayout><main className="policy-page"><h1>Privacy notice</h1><p>Account and workspace information is stored for the features you use. Public contact messages include the details you provide and are stored for review by authorized ProofPath administrators. Avoid sending credentials, identity documents, grades or other sensitive information through the contact form. This local build does not send email or connect to an external generative AI provider.</p></main></PublicLayout>}/>
 <Route path="/terms" element={<PublicLayout><main className="policy-page"><h1>Terms</h1><p>ProofPath provides research organization tools. Opportunity records must be checked against their listed sources; no admission or funding outcome is promised.</p></main></PublicLayout>}/>
 <Route path="/app" element={<Protected/>}>
  <Route index element={<DashboardPage/>}/>
  <Route path="opportunities" element={<OpportunitiesPage/>}/>
  <Route path="opportunities/:id" element={<OpportunityDetailPage/>}/>
  <Route path="universities" element={<UniversitiesPage/>}/>
  <Route path="universities/:id" element={<UniversityDetailPage/>}/>
  <Route path="programs" element={<ProgramsPage/>}/>
  <Route path="programs/:id" element={<ProgramDetailPage/>}/>
  <Route path="scholarships" element={<ScholarshipsPage/>}/>
  <Route path="scholarships/:id" element={<ScholarshipDetailPage/>}/>
  <Route path="compare" element={<ComparePage/>}/>
  <Route path="copilot" element={<CopilotPage/>}/>
  <Route path="applications" element={<ApplicationsPage/>}/>
  <Route path="deadlines" element={<DeadlinesPage/>}/>
  <Route path="tests" element={<TestPlannerPage/>}/>
  <Route path="budget" element={<BudgetPlannerPage/>}/>
  <Route path="research" element={<ResearchLibraryPage/>}/>
  <Route path="saved-searches" element={<SavedSearchesPage/>}/>
  <Route path="cv-studio" element={<CVStudioPage/>}/>
  <Route path="cv-studio/:id" element={<CVEditorPage/>}/>
  <Route path="pathfinder" element={<PathfinderPage/>}/>
  <Route path="profile" element={<ProfilePage/>}/>
  <Route path="settings" element={<SettingsPage/>}/>
  <Route path="admin" element={<AdminPage/>}/>
  <Route path="admin/contact" element={<AdminContactPage/>}/>
  <Route path="admin/catalog" element={<AdminCatalogPage/>}/>
  <Route path="admin/requirements" element={<AdminRequirementsPage/>}/>
  <Route path="admin/catalogue-ops" element={<CatalogueOperationsPage/>}/>
  <Route path="admin/scholarships" element={<AdminScholarshipPage/>}/>
  <Route path="help" element={<SimpleModulePage title="Help center" eyebrow="SUPPORT" text="Account support and security information."/>}/>
  <Route path="*" element={<Navigate to="/app" replace/>}/>
 </Route>
 <Route path="*" element={<Navigate to="/" replace/>}/>
</Routes></AuthProvider></BrowserRouter>}

export default App;
