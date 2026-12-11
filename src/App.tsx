import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { lazy, Suspense, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './auth';
import './index.css';
import './accessibility-overrides.css';
import { AtlasPublicHeader, AtlasPublicFooter } from './components/AtlasPublicShell';

const LandingPage=lazy(()=>import('./components/AtlasPublicSite').then(m=>({default:m.AtlasHomePage})));
const ContactPage=lazy(()=>import('./components/PublicSite').then(m=>({default:m.ContactPage})));
const PublicCataloguePage=lazy(()=>import('./components/PublicCataloguePages').then(m=>({default:m.PublicCataloguePage})));
const PublicRecordDetail=lazy(()=>import('./components/PublicCataloguePages').then(m=>({default:m.PublicRecordDetail})));
const PublicAboutPage=lazy(()=>import('./components/PublicCataloguePages').then(m=>({default:m.PublicAboutPage})));
const AuthPage=lazy(()=>import('./components/AtlasAuthPage').then(m=>({default:m.AtlasAuthPage})));
const OnboardingPage=lazy(()=>import('./components/OnboardingPage').then(m=>({default:m.OnboardingPage})));
const ResourceCentrePage=lazy(()=>import('./components/ResourceCentrePage').then(m=>({default:m.ResourceCentrePage})));
const ForgotPasswordPage=lazy(()=>import('./components/AccountRecoveryPages').then(m=>({default:m.ForgotPasswordPage})));
const ResetPasswordPage=lazy(()=>import('./components/AccountRecoveryPages').then(m=>({default:m.ResetPasswordPage})));
const VerifyEmailPage=lazy(()=>import('./components/AccountRecoveryPages').then(m=>({default:m.VerifyEmailPage})));
const FeaturePage=lazy(()=>import('./components/FeaturePages').then(m=>({default:m.FeaturePage})));
const AppShell=lazy(()=>import('./components/Workspace').then(m=>({default:m.AppShell})));
const DashboardPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.DashboardPage})));
const AtlasDashboardGuidance=lazy(()=>import('./components/AtlasDashboardGuidance').then(m=>({default:m.AtlasDashboardGuidance})));
const OpportunityDetailPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.OpportunityDetailPage})));
const OpportunitiesPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.OpportunitiesPage})));
const ComparePage=lazy(()=>import('./components/Workspace').then(m=>({default:m.ComparePage})));
const CopilotPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.CopilotPage})));
const ApplicationsPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.ApplicationsPage})));
const DeadlinesPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.DeadlinesPage})));
const ProfilePage=lazy(()=>import('./components/Workspace').then(m=>({default:m.ProfilePage})));
const SettingsPage=lazy(()=>import('./components/Workspace').then(m=>({default:m.SettingsPage})));
const WorkspaceThemeControl=lazy(()=>import('./components/WorkspaceThemeControl').then(m=>({default:m.WorkspaceThemeControl})));
const AdminPage=lazy(()=>import('./components/AdminAccessPage').then(m=>({default:m.AdminAccessPage})));
const AdminContactPage=lazy(()=>import('./components/AdminContactPage'));
const UniversitiesPage=lazy(()=>import('./components/CatalogueExplorerPages').then(m=>({default:m.UniversityExplorerPage})));
const UniversityDetailPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.UniversityDetailPage})));
const ProgramsPage=lazy(()=>import('./components/CatalogueExplorerPages').then(m=>({default:m.ProgrammeExplorerPage})));
const ProgramDetailPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.ProgramDetailPage})));
const AdminCatalogPage=lazy(()=>import('./components/DiscoveryPages').then(m=>({default:m.AdminCatalogPage})));
const ScholarshipsPage=lazy(()=>import('./components/ScholarshipExplorerPage').then(m=>({default:m.ScholarshipExplorerPage})));
const ScholarshipDetailPage=lazy(()=>import('./components/ScholarshipPages').then(m=>({default:m.ScholarshipDetailPage})));
const AdminScholarshipPage=lazy(()=>import('./components/ScholarshipPages').then(m=>({default:m.AdminScholarshipPage})));
const TestPlannerPage=lazy(()=>import('./components/TestPlanner').then(m=>({default:m.TestPlannerPage})));
const BudgetPlannerPage=lazy(()=>import('./components/BudgetPlanner').then(m=>({default:m.BudgetPlannerPage})));
const ResearchLibraryPage=lazy(()=>import('./components/ResearchPages').then(m=>({default:m.ResearchLibraryPage})));
const SavedSearchesPage=lazy(()=>import('./components/ResearchPages').then(m=>({default:m.SavedSearchesPage})));
const PathfinderPage=lazy(()=>import('./components/Pathfinder').then(m=>({default:m.PathfinderPage})));
const AtlasPathfinderPage=lazy(()=>import('./components/AtlasPathfinderPage').then(m=>({default:m.AtlasPathfinderPage})));
const AdminRequirementsPage=lazy(()=>import('./components/AdminRequirementsPage').then(m=>({default:m.AdminRequirementsPage})));
const CatalogueOperationsPage=lazy(()=>import('./components/CatalogueOperationsPage').then(m=>({default:m.CatalogueOperationsPage})));
const CatalogueReviewPage=lazy(()=>import('./components/CatalogueReviewPage').then(m=>({default:m.CatalogueReviewPage})));
const CVStudioPage=lazy(()=>import('./components/CVStudio').then(m=>({default:m.CVStudioPage})));
const CVEditorPage=lazy(()=>import('./components/CVStudio').then(m=>({default:m.CVEditorPage})));
const SimpleModulePage=lazy(()=>import('./components/Workspace').then(m=>({default:m.SimpleModulePage})));
const ComparisonLabPage=lazy(()=>import('./components/PhaseDExtensionPages').then(m=>({default:m.ComparisonLabPage})));
const ScholarshipMatchingPage=lazy(()=>import('./components/PhaseDExtensionPages').then(m=>({default:m.ScholarshipMatchingPage})));
const GlobalAtlas=lazy(()=>import('./components/PhaseDExtensionPages').then(m=>({default:m.GlobalAtlas})));
const PathfinderRoadmap=lazy(()=>import('./components/PhaseDExtensionPages').then(m=>({default:m.PathfinderRoadmap})));
const IntelligencePage=lazy(()=>import('./components/IntelligencePage').then(m=>({default:m.IntelligencePage})));
const ApplicationCommandCenterPage=lazy(()=>import('./components/ApplicationStudio').then(m=>({default:m.ApplicationCommandCenterPage})));
const DocumentVaultPage=lazy(()=>import('./components/ApplicationStudio').then(m=>({default:m.DocumentVaultPage})));
const WritingStudioPage=lazy(()=>import('./components/ApplicationStudio').then(m=>({default:m.WritingStudioPage})));
const ReadinessPage=lazy(()=>import('./components/ApplicationStudio').then(m=>({default:m.ReadinessPage})));
const ProjectCompletionPage=lazy(()=>import('./components/ProjectCompletionPage').then(m=>({default:m.ProjectCompletionPage})));
const ResearchReviewPage=lazy(()=>import('./components/ResearchReviewPage').then(m=>({default:m.ResearchReviewPage})));
const ResearchCandidatePreviewPage=lazy(()=>import('./components/ResearchCandidatePreviewPage').then(m=>({default:m.ResearchCandidatePreviewPage})));
const AcademicDashboardGuidance=lazy(()=>import('./components/CatalogueExplorerPages').then(m=>({default:m.AcademicDashboardGuidance})));
const PromptLibraryPage=lazy(()=>import('./components/PromptLibraryPage').then(m=>({default:m.PromptLibraryPage})));
const DataLifecyclePage=lazy(()=>import('./components/DataLifecyclePage').then(m=>({default:m.DataLifecyclePage})));
const TechnicalDocsPage=lazy(()=>import('./components/TechnicalDocsPage').then(m=>({default:m.TechnicalDocsPage})));
const AtlasPreviewPage=lazy(()=>import('./components/AtlasFoundation').then(m=>({default:m.AtlasPreviewPage})));
const offlinePreviewModulePath='/src/components/OfflineCompletionPreview.tsx';
const OfflineCompletionPreview=import.meta.env.DEV?lazy(()=>import(/* @vite-ignore */ offlinePreviewModulePath).then(m=>({default:m.OfflineCompletionPreview}))):null;

const SuspenseView=({children}:{children:ReactNode})=><Suspense fallback={<main className="route-loading" aria-busy="true"><div className="route-loading__bar" aria-hidden="true"/><span className="sr-only">Loading ProofPath…</span></main>}>{children}</Suspense>;
function PublicLayout({children}:{children:ReactNode}){return <div className="atlas-public public-page"><SuspenseView><><AtlasPublicHeader/>{children}<AtlasPublicFooter/></></SuspenseView></div>}
function Protected(){const {user,loading}=useAuth();if(loading)return <main className="auth-page"><div className="inline-notice" role="status">Restoring your secure session…</div></main>;return user?<SuspenseView><AppShell/></SuspenseView>:<Navigate to="/login" replace/>}
function LoginRedirect({mode}:{mode:'login'|'register'}){const {user,loading}=useAuth();if(loading)return <main className="auth-page"><div className="inline-notice" role="status">Checking your session…</div></main>;return user&&mode==='login'?<Navigate to="/app" replace/>:<SuspenseView><AuthPage mode={mode}/></SuspenseView>}
function FeatureRoute(){const {slug=''}=useParams();return <SuspenseView><FeaturePage slug={slug}/></SuspenseView>}
function OnboardingRoute(){const {user,loading}=useAuth();if(loading)return <main className="auth-page"><div className="inline-notice" role="status">Restoring your secure session…</div></main>;return user?<SuspenseView><OnboardingPage/></SuspenseView>:<Navigate to="/login" replace/>}
function DevelopmentCompletionRoute(){if(!import.meta.env.DEV||!OfflineCompletionPreview)return <Navigate to="/" replace/>;const Preview=OfflineCompletionPreview;return <SuspenseView><Preview/></SuspenseView>;}

function App(){return <BrowserRouter><AuthProvider><Routes>
 <Route path="/" element={<SuspenseView><LandingPage/></SuspenseView>}/>
 <Route path="/about" element={<PublicLayout><PublicAboutPage/></PublicLayout>}/>
 <Route path="/search" element={<PublicLayout><PublicCataloguePage/></PublicLayout>}/>
 <Route path="/universities" element={<PublicLayout><PublicCataloguePage kind="universities"/></PublicLayout>}/>
 <Route path="/universities/:id" element={<PublicLayout><PublicRecordDetail kind="universities"/></PublicLayout>}/>
 <Route path="/programs" element={<PublicLayout><PublicCataloguePage kind="programs"/></PublicLayout>}/>
 <Route path="/programs/:id" element={<PublicLayout><PublicRecordDetail kind="programs"/></PublicLayout>}/>
 <Route path="/scholarships" element={<PublicLayout><PublicCataloguePage kind="scholarships"/></PublicLayout>}/>
 <Route path="/scholarships/:id" element={<PublicLayout><PublicRecordDetail kind="scholarships"/></PublicLayout>}/>
 <Route path="/contact" element={<PublicLayout><ContactPage/></PublicLayout>}/>
 <Route path="/features/:slug" element={<FeatureRoute/>}/>
 <Route path="/login" element={<LoginRedirect mode="login"/>}/>
 <Route path="/register" element={<LoginRedirect mode="register"/>}/>
 <Route path="/onboarding" element={<OnboardingRoute/>}/>
 <Route path="/forgot-password" element={<SuspenseView><ForgotPasswordPage/></SuspenseView>}/>
 <Route path="/reset-password" element={<SuspenseView><ResetPasswordPage/></SuspenseView>}/>
 <Route path="/verify-email" element={<SuspenseView><VerifyEmailPage/></SuspenseView>}/>
 {import.meta.env.DEV&&<Route path={['dev','preview','completion'].join('/')} element={<DevelopmentCompletionRoute/>}/>}
 <Route path="/privacy" element={<PublicLayout><main className="policy-page"><h1>Privacy notice</h1><p>Account and workspace information is stored for the features you use. Public contact messages include the details you provide and are stored for review by authorized ProofPath administrators. Avoid sending credentials, identity documents, grades or other sensitive information through the contact form. This local build does not send email or connect to an external generative AI provider.</p></main></PublicLayout>}/>
 <Route path="/terms" element={<PublicLayout><main className="policy-page"><h1>Terms</h1><p>ProofPath provides research organization tools. Opportunity records must be checked against their listed sources; no admission or funding outcome is promised.</p></main></PublicLayout>}/>
 <Route path="/atlas-preview" element={<SuspenseView><AtlasPreviewPage/></SuspenseView>}/>
 <Route path="/resources" element={<SuspenseView><ResourceCentrePage/></SuspenseView>}/>
 <Route path="/docs/prompts" element={<PublicLayout><PromptLibraryPage/></PublicLayout>}/>
 <Route path="/docs" element={<PublicLayout><TechnicalDocsPage/></PublicLayout>}/>
 <Route path="/docs/data" element={<PublicLayout><DataLifecyclePage/></PublicLayout>}/>
 <Route path="/docs/ai" element={<PublicLayout><TechnicalDocsPage section="ai"/></PublicLayout>}/>
 <Route path="/docs/mcp" element={<PublicLayout><TechnicalDocsPage section="mcp"/></PublicLayout>}/>
 <Route path="/app" element={<Protected/>}>
  <Route index element={<><DashboardPage/><SuspenseView><AcademicDashboardGuidance/></SuspenseView><SuspenseView><AtlasDashboardGuidance/></SuspenseView></>}/>
  <Route path="opportunities" element={<OpportunitiesPage/>}/>
  <Route path="opportunities/:id" element={<OpportunityDetailPage/>}/>
  <Route path="universities" element={<UniversitiesPage/>}/>
  <Route path="universities/:id" element={<UniversityDetailPage/>}/>
  <Route path="programs" element={<ProgramsPage/>}/>
  <Route path="programs/:id" element={<ProgramDetailPage/>}/>
  <Route path="scholarships" element={<ScholarshipsPage/>}/>
  <Route path="scholarships/:id" element={<ScholarshipDetailPage/>}/>
  <Route path="preview-catalogue" element={<ResearchCandidatePreviewPage/>}/>
  <Route path="preview-catalogue/:previewId" element={<ResearchCandidatePreviewPage/>}/>
  <Route path="compare" element={<ComparisonLabPage/>}/>
  <Route path="atlas" element={<GlobalAtlas/>}/>
  <Route path="scholarship-matches" element={<ScholarshipMatchingPage/>}/>
  <Route path="pathfinder-roadmap" element={<PathfinderRoadmap/>}/>
  <Route path="copilot" element={<CopilotPage/>}/>
  <Route path="applications" element={<ApplicationCommandCenterPage/>}/>
  <Route path="deadlines" element={<DeadlinesPage/>}/>
  <Route path="tests" element={<TestPlannerPage/>}/>
  <Route path="budget" element={<BudgetPlannerPage/>}/>
  <Route path="research" element={<ResearchLibraryPage/>}/>
  <Route path="saved-searches" element={<SavedSearchesPage/>}/>
  <Route path="cv-studio" element={<CVStudioPage/>}/>
  <Route path="cv-studio/:id" element={<CVEditorPage/>}/>
  <Route path="documents" element={<DocumentVaultPage/>}/>
  <Route path="writing" element={<WritingStudioPage/>}/>
  <Route path="readiness" element={<ReadinessPage/>}/>
  <Route path="pathfinder" element={<AtlasPathfinderPage/>}/>
  <Route path="pathfinder/matcher" element={<PathfinderPage/>}/>
  <Route path="intelligence" element={<IntelligencePage/>}/>
  <Route path="profile" element={<ProfilePage/>}/>
  <Route path="settings" element={<><SettingsPage/><SuspenseView><WorkspaceThemeControl/></SuspenseView></>}/>
  <Route path="admin" element={<AdminPage/>}/>
  <Route path="admin/contact" element={<AdminContactPage/>}/>
  <Route path="admin/catalog" element={<AdminCatalogPage/>}/>
  <Route path="admin/requirements" element={<AdminRequirementsPage/>}/>
  <Route path="admin/catalogue-ops" element={<CatalogueOperationsPage/>}/>
  <Route path="admin/catalogue-review" element={<CatalogueReviewPage/>}/>
  <Route path="admin/completion" element={<ProjectCompletionPage/>}/>
  <Route path="admin/research-review" element={<ResearchReviewPage/>}/>
  <Route path="admin/scholarships" element={<AdminScholarshipPage/>}/>
  <Route path="help" element={<SimpleModulePage title="Help center" eyebrow="SUPPORT" text="Account support and security information."/>}/>
  <Route path="*" element={<Navigate to="/app" replace/>}/>
 </Route>
 <Route path="*" element={<Navigate to="/" replace/>}/>
</Routes></AuthProvider></BrowserRouter>}

export default App;
