import { BrowserRouter, Link, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { lazy, Suspense, type ReactNode } from 'react';
import { AuthProvider, useAuth } from './auth';
import './index.css';
import './accessibility-overrides.css';
import { AtlasPublicHeader, AtlasPublicFooter } from './components/AtlasPublicShell';

const LandingPage=lazy(()=>import('./components/AtlasPublicSite').then(m=>({default:m.AtlasHomePage})));
const ContactPage=lazy(()=>import('./components/PublicSite').then(m=>({default:m.ContactPage})));
const BusinessPage=lazy(()=>import('./components/BusinessPages').then(m=>({default:m.BusinessPage})));
const CommercialReadinessPage=lazy(()=>import('./components/CommercialReadinessPage').then(m=>({default:m.CommercialReadinessPage})));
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
const AdminUsersPage=lazy(()=>import('./components/AdminUsersPage').then(m=>({default:m.AdminUsersPage})));
const AdminAuditPage=lazy(()=>import('./components/AdminAuditPage').then(m=>({default:m.AdminAuditPage})));
const AdminContactPage=lazy(()=>import('./components/AdminContactPage'));
const AdminCatalogueCorrectionsPage=lazy(()=>import('./components/AdminCatalogueCorrectionsPage').then(m=>({default:m.AdminCatalogueCorrectionsPage})));
const CommercialAdminPage=lazy(()=>import('./components/CommercialAdminPages').then(m=>({default:m.CommercialAdminPage})));
const BusinessAnalyticsPage=lazy(()=>import('./components/CommercialAdminPages').then(m=>({default:m.BusinessAnalyticsPage})));
const PilotFeedbackPage=lazy(()=>import('./components/CommercialAdminPages').then(m=>({default:m.PilotFeedbackPage})));
const UniversitiesPage=lazy(()=>import('./components/CatalogueExplorerPages').then(m=>({default:m.UniversityCatalogueEntryPage})));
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
const StudyPathwayPlannerPage=lazy(()=>import('./components/StudyPathwayPlannerPage').then(m=>({default:m.StudyPathwayPlannerPage})));
const StudentJourneyPage=lazy(()=>import('./components/StudentJourneyPage').then(m=>({default:m.StudentJourneyPage})));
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
const UniversityDiscoveryPage=lazy(()=>import('./components/UniversityDiscoveryPage').then(m=>({default:m.UniversityDiscoveryPage})));
const ApplicationCommandCenterPage=lazy(()=>import('./components/ApplicationStudio').then(m=>({default:m.ApplicationCommandCenterPage})));
const PersonalOpportunityLibraryPage=lazy(()=>import('./components/PersonalOpportunityLibraryPage').then(m=>({default:m.PersonalOpportunityLibraryPage})));
const SourceListedDiscoveryPage=lazy(()=>import('./components/SourceListedDiscoveryPage').then(m=>({default:m.SourceListedDiscoveryPage})));
const AdminSourceListedReleasePage=lazy(()=>import('./components/SourceListedDiscoveryPage').then(m=>({default:m.AdminSourceListedReleasePage})));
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
const CompetitorBenchmarkPage=lazy(()=>import('./components/CompetitorBenchmarkPage').then(m=>({default:m.CompetitorBenchmarkPage})));
const WorkspacesPage=lazy(()=>import('./components/WorkspacesPage').then(m=>({default:m.WorkspacesPage})));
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
 <Route path="/benchmark" element={<PublicLayout><CompetitorBenchmarkPage/></PublicLayout>}/>
 <Route path="/search" element={<PublicLayout><PublicCataloguePage/></PublicLayout>}/>
 <Route path="/universities" element={<PublicLayout><PublicCataloguePage kind="universities"/></PublicLayout>}/>
 <Route path="/universities/:id" element={<PublicLayout><PublicRecordDetail kind="universities"/></PublicLayout>}/>
 <Route path="/programs" element={<PublicLayout><PublicCataloguePage kind="programs"/></PublicLayout>}/>
 <Route path="/programs/:id" element={<PublicLayout><PublicRecordDetail kind="programs"/></PublicLayout>}/>
 <Route path="/scholarships" element={<PublicLayout><PublicCataloguePage kind="scholarships"/></PublicLayout>}/>
 <Route path="/scholarships/:id" element={<PublicLayout><PublicRecordDetail kind="scholarships"/></PublicLayout>}/>
 <Route path="/contact" element={<PublicLayout><ContactPage/></PublicLayout>}/>
 <Route path="/product" element={<PublicLayout><BusinessPage page="product"/></PublicLayout>}/>
 <Route path="/how-it-works" element={<PublicLayout><BusinessPage page="how"/></PublicLayout>}/>
 <Route path="/for-students" element={<PublicLayout><BusinessPage page="students"/></PublicLayout>}/>
 <Route path="/for-universities" element={<PublicLayout><BusinessPage page="universities"/></PublicLayout>}/>
 <Route path="/for-consultants" element={<PublicLayout><BusinessPage page="consultants"/></PublicLayout>}/>
 <Route path="/pricing" element={<PublicLayout><BusinessPage page="pricing"/></PublicLayout>}/>
 <Route path="/roadmap" element={<PublicLayout><CommercialReadinessPage/></PublicLayout>}/>
 <Route path="/trust" element={<PublicLayout><BusinessPage page="trust"/></PublicLayout>}/>
 <Route path="/faq" element={<PublicLayout><BusinessPage page="faq"/></PublicLayout>}/>
 <Route path="/ai-architecture" element={<PublicLayout><BusinessPage page="ai"/></PublicLayout>}/>
 <Route path="/book-demo" element={<PublicLayout><BusinessPage page="demo"/></PublicLayout>}/>
 <Route path="/features/:slug" element={<FeatureRoute/>}/>
 <Route path="/login" element={<LoginRedirect mode="login"/>}/>
 <Route path="/register" element={<LoginRedirect mode="register"/>}/>
 <Route path="/onboarding" element={<OnboardingRoute/>}/>
 <Route path="/forgot-password" element={<SuspenseView><ForgotPasswordPage/></SuspenseView>}/>
 <Route path="/reset-password" element={<SuspenseView><ResetPasswordPage/></SuspenseView>}/>
 <Route path="/verify-email" element={<SuspenseView><VerifyEmailPage/></SuspenseView>}/>
 {import.meta.env.DEV&&<Route path={['dev','preview','completion'].join('/')} element={<DevelopmentCompletionRoute/>}/>}
 <Route path="/privacy" element={<PublicLayout><main className="policy-page"><h1>Privacy notice</h1><p>ProofPath stores account and workspace information to provide the features you use. Student records are account-scoped and are not part of public catalogue pages. In an agency workspace, adult-classified students may choose specific study-planning fields to share with workspace managers and an assigned counsellor; membership alone does not share those fields, and consent can be withdrawn. Unknown and under-18 age classifications cannot grant this sharing. Institution workspaces and analyst roles do not receive individual student planning summaries. Public contact messages include the details you submit and are available to authorized administrators for support review.</p><h2>AI and service providers</h2><p>When an administrator configures an AI provider, a Copilot request may send your message and selected workspace context to that provider to generate a response. Do not include passwords, identity numbers, financial account details, or other information you would not want processed by that provider. Uploaded document files are not sent automatically by the Copilot workflow. Provider configuration and retention terms are separate from ProofPath, and this notice does not assert that a live provider is configured for the current deployment.</p><p>Transactional email may be sent through a server-configured provider for account verification or password recovery. Provider credentials remain server-side. Do not send sensitive documents through the contact form; use the authenticated Document Vault for private files.</p><h2>Your choices</h2><p>You can export your account data from Settings, delete individual documents, or request account deletion. Document deletion removes the document and its linked versions, extraction results, and application attachments from the application database. Database-provider backups and infrastructure logs follow their own retention schedules, which ProofPath does not control from this interface.</p><p>For privacy questions, use the <Link to="/contact">contact page</Link>. Avoid including account credentials or document contents in support messages.</p><small>Operational product notice · 12 December 2026</small></main></PublicLayout>}/>
 <Route path="/terms" element={<PublicLayout><main className="policy-page"><h1>Terms of use</h1><p>ProofPath provides education research and planning tools. It is not an admissions authority, immigration adviser, scholarship provider, or substitute for advice from the institution or public authority responsible for a decision.</p><h2>Check primary sources</h2><p>Catalogue details can change. Before applying, paying a fee, or making travel or education decisions, confirm current requirements, deadlines, fees, eligibility and application instructions with the official source linked on the record. ProofPath does not promise admission, funding, visa approval, or any other outcome.</p><h2>Account use</h2><p>Keep your sign-in details private and use the authenticated workspace only for information you are authorized to store. Do not attempt to access another person's account or private review data. You remain responsible for reviewing AI-generated guidance and any document values you confirm.</p><p>For account questions, visit <Link to="/contact">Support</Link>. These operational terms are not a substitute for owner and legal review.</p><small>Operational product notice · 12 December 2026</small></main></PublicLayout>}/>
 <Route path="/data-retention" element={<PublicLayout><main className="policy-page"><h1>Data retention</h1><p>ProofPath uses PostgreSQL for account and workspace data. Account deletion removes the user and rows configured to cascade with that account. Minimal audit events may remain without a linked account so security and administrative actions can be traced.</p><h2>Documents</h2><p>Deleting a Document Vault item removes its stored file, historical file versions, extraction results, and application attachment links in one database transaction. Document expiry dates are informational; an expired date does not currently trigger automatic deletion.</p><h2>Backups and operational records</h2><p>Application-level deletion does not immediately erase copies from database backups, provider-managed logs, or infrastructure snapshots. Their retention and purge schedules depend on the configured providers and have not been verified for this code checkout. AI usage records contain provider and usage metadata, not the full prompt text. Contact submissions are retained separately from account data until an authorized administrator removes them.</p><p>You can export account data or request support at <Link to="/contact">Contact</Link>.</p><small>Operational product notice · 12 December 2026</small></main></PublicLayout>}/>
 <Route path="/refunds" element={<PublicLayout><main className="policy-page"><h1>Payments and refunds</h1><p>This application checkout does not currently offer a live paid subscription or collect payment. No purchase, recurring charge, refund, or payment receipt should be inferred from a plan description or preview screen.</p><p>If a payment has been taken through a separate owner-operated channel, contact the support team with the transaction reference and do not include card or banking credentials. A formal refund policy must be approved and published by the owner before live payments are enabled.</p><p>For support, visit <Link to="/contact">Contact</Link>.</p><small>Operational product notice · 12 December 2026</small></main></PublicLayout>}/>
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
  <Route path="source-listed-discovery" element={<SourceListedDiscoveryPage/>}/>
  <Route path="source-listed-discovery/:type/:recordKey" element={<SourceListedDiscoveryPage/>}/>
  <Route path="pathfinder-roadmap" element={<PathfinderRoadmap/>}/>
  <Route path="copilot" element={<CopilotPage/>}/>
  <Route path="applications" element={<ApplicationCommandCenterPage/>}/>
  <Route path="applications/:applicationId" element={<ApplicationCommandCenterPage/>}/>
  <Route path="personal-opportunities" element={<PersonalOpportunityLibraryPage/>}/>
  <Route path="personal-opportunities/scholarships" element={<PersonalOpportunityLibraryPage/>}/>
  <Route path="personal-opportunities/compare" element={<PersonalOpportunityLibraryPage/>}/>
  <Route path="personal-opportunities/saved-comparisons" element={<PersonalOpportunityLibraryPage/>}/>
  <Route path="personal-opportunities/saved-comparisons/:comparisonId" element={<PersonalOpportunityLibraryPage/>}/>
  <Route path="personal-opportunities/:opportunityId" element={<PersonalOpportunityLibraryPage/>}/>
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
  <Route path="study-pathways" element={<StudyPathwayPlannerPage/>}/>
  <Route path="student-journey" element={<StudentJourneyPage/>}/>
  <Route path="pathfinder/matcher" element={<PathfinderPage/>}/>
  <Route path="intelligence" element={<IntelligencePage/>}/>
  <Route path="discover-universities" element={<UniversityDiscoveryPage/>}/>
  <Route path="profile" element={<ProfilePage/>}/>
  <Route path="settings" element={<><SettingsPage/><SuspenseView><WorkspaceThemeControl/></SuspenseView></>}/>
  <Route path="workspaces" element={<WorkspacesPage/>}/>
  <Route path="admin" element={<AdminPage/>}/>
  <Route path="admin/users" element={<AdminUsersPage/>}/>
  <Route path="admin/audit" element={<AdminAuditPage/>}/>
  <Route path="admin/contact" element={<AdminContactPage/>}/>
  <Route path="admin/corrections" element={<AdminCatalogueCorrectionsPage/>}/>
  <Route path="admin/commercial" element={<CommercialAdminPage/>}/>
  <Route path="admin/analytics" element={<BusinessAnalyticsPage/>}/>
  <Route path="pilot-feedback" element={<PilotFeedbackPage/>}/>
  <Route path="admin/catalog" element={<AdminCatalogPage/>}/>
  <Route path="admin/requirements" element={<AdminRequirementsPage/>}/>
  <Route path="admin/catalogue-ops" element={<CatalogueOperationsPage/>}/>
  <Route path="admin/source-listed-discovery" element={<AdminSourceListedReleasePage/>}/>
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
