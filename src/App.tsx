import { ProfilePage } from './components/ProfilePage';
import { UniversityBrand } from './components/UniversityBrand';
import { navigate, useRoute, tabForPath, tabPaths, openPanel, closePanel, replacePanel } from './utils/navigation';
import { api } from './auth';
import React, { useState, useEffect } from 'react';
import { 
  UserProfile, 
  PortfolioProject, 
  JobPosting, 
  ScoutOffer 
} from './types';
import { Navbar } from './components/Navbar';
import { PortfolioGrid } from './components/PortfolioGrid';
import { TrendingBanner } from './components/TrendingBanner';
import { PortfolioDetailPage } from './components/PortfolioDetailPage';
import { PortfolioEditorModal } from './components/PortfolioEditorModal';
import { PortalAuthModal } from './components/PortalAuthModal';
import { ScoutModal } from './components/ScoutModal';
import { CareerSection } from './components/CareerSection';
import { MyPortfolioManager } from './components/MyPortfolioManager';
import { CoffeeChatModal } from './components/CoffeeChatModal';
import { CoffeeChatSection } from './components/CoffeeChatSection';
import { VideoCallRoom } from './components/VideoCallRoom';
import { CheckCircle2 } from 'lucide-react';

export default function App({initialUser,isAdmin,onLogout,loggingOut,onOpenAdmin,onProfileUpdated}:{initialUser:UserProfile;isAdmin:boolean;onLogout:()=>void;loggingOut:boolean;onOpenAdmin:()=>void;onProfileUpdated:(user:UserProfile)=>void}) {
  const [currentUser,setCurrentUser]=useState(initialUser);
  const [projects, setProjects] = useState<PortfolioProject[]>([]);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [scoutOffers, setScoutOffers] = useState<ScoutOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [dbError, setDbError] = useState('');
  // Navigation State
  const route=useRoute();
  const activeTab=tabForPath(route);
  const setActiveTab=(tab:keyof typeof tabPaths)=>navigate(tabPaths[tab]);
  const params=new URLSearchParams(route.split('?')[1] || '');
  const projectId=params.get('project');

  // Modals State
  const selectedProject=projects.find(p=>p.id===projectId)||null;
  const closeProject=()=>closePanel(tabPaths[activeTab]);
  const isUploadModalOpen=params.has('editor');
  const editingProject=projects.find(p=>p.id===params.get('editor'))||null;
  const isPortalAuthOpen=params.has('editProfile');
  const profileId=params.get('creator') || (params.has('profile') ? currentUser.id : null);
  const profileUser=profileId === currentUser.id ? currentUser : projects.find(p=>p.author.id===profileId && p.isPublished)?.author;
  const openAuthorProfile=(id:string)=>openPanel(`${tabPaths[activeTab]}?creator=${encodeURIComponent(id)}`);
  const editProfile=(tab:'about'|'contact')=>openPanel(`${tabPaths[activeTab]}?creator=${encodeURIComponent(currentUser.id)}&editProfile=${tab}`);
  const openEditor=(project?:PortfolioProject)=>openPanel(`${tabPaths[activeTab]}?editor=${encodeURIComponent(project?.id || 'new')}`);
  const openProfile=()=>openAuthorProfile(currentUser.id);
  const [scoutTargetProject, setScoutTargetProject] = useState<PortfolioProject | null>(null);
  const [coffeeChatProject, setCoffeeChatProject] = useState<PortfolioProject | null>(null);
  const callId = params.get('call');
  const joinCall = (id: string) => openPanel(`${tabPaths[activeTab]}?call=${encodeURIComponent(id)}`);

  // Toast State
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const receive = (data: { projects: PortfolioProject[]; jobs: JobPosting[]; scouts: ScoutOffer[] }) => {
    setProjects(data.projects); setJobs(data.jobs); setScoutOffers(data.scouts.filter(s => s.receiverUserId === currentUser.id));

  };
  const request = (payload?:object) => api(payload?'action':'state',payload);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    request().then(data => { if (!cancelled) { receive(data); setDbError(''); const saved = data.profiles.find((p: UserProfile) => p.id === currentUser.id); if (saved) setCurrentUser(saved); } })
      .catch(e => { if (!cancelled) setDbError(e.message); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [currentUser.id]);
  const action = async (payload: object) => { const data = await request(payload); receive(data); return data; };
  const report = (promise: Promise<unknown>) => { void promise.catch(e => showToast(e.message)); };
  const handleToggleLike = (id: string) => report(action({ action: 'like', id }));
  const handleSelectProject = (project: PortfolioProject) => {
    openPanel(`${tabPaths[activeTab]}?project=${encodeURIComponent(project.id)}`); report(action({ action: 'view', id: project.id }));
  };
  const handleAddComment = async (id: string, content: string) => {
    await action({ action: 'comment', id, content, author: currentUser }); showToast('피드백이 DB에 저장되었습니다.');
  };
  const handleSaveProject = async (project: PortfolioProject) => {
    await action({ action: 'save', kind: 'projects', item: project }); showToast('작품이 DB에 저장되었습니다.');
  };
  const handleDeleteProject = (id: string) => {
    if (window.confirm('해당 작품을 삭제하시겠습니까?')) report(action({ action: 'delete', id }).then(() => showToast('작품이 삭제되었습니다.')));
  };
  const handleTogglePublish = (id: string) => report(action({ action: 'publish', id }));
  const handleApplyJob = async (id: string, portfolioId: string) => { await action({ action: 'apply', id, portfolioId }); showToast('지원 내역이 DB에 저장되었습니다.'); };
  const handlePostJob = async (item: JobPosting) => { await action({ action: 'save', kind: 'jobs', item }); showToast('채용 공고가 DB에 저장되었습니다.'); };
  const handleSendScoutOffer = async (item: ScoutOffer) => { await action({ action: 'save', kind: 'scouts', item }); showToast('스카우트 제안이 DB에 저장되었습니다.'); };
  const handleUpdateScoutStatus = (id: string, status: ScoutOffer['status']) => report(action({ action: 'scoutStatus', id, status }));
  // Filter projects owned by current user
  const myProjects = projects.filter(
    (p) =>
      p.author.id === currentUser.id
  );

  if (loading || dbError) return <div className="p-10 text-center"><h1 className="text-xl font-semibold">{loading ? '서버 DB를 불러오는 중입니다…' : '서버 DB에 연결하지 못했습니다.'}</h1>{dbError && <><p className="my-4">{dbError}</p><button onClick={() => window.location.reload()}>다시 시도</button></>}</div>;
  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex flex-col selection:bg-[#E6002D] selection:text-white">
      {/* Global Navbar (Apple Glass) */}
      <Navbar
        currentUser={currentUser}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={onLogout}
        loggingOut={loggingOut}
        onOpenAdmin={isAdmin ? onOpenAdmin : undefined}
        onOpenPortalAuth={openProfile}
        unreadScoutCount={scoutOffers.length}
      />

      {/* Main Content Area */}
      <main className={projectId || profileId ? 'flex-1 w-full bg-white' : 'flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8'}>
        {profileId ? (profileUser ? <ProfilePage key={profileId} user={profileUser} projects={projects} isOwner={profileId===currentUser.id} onBack={()=>closePanel(tabPaths[activeTab])} onEdit={editProfile} onUpload={()=>openEditor()} onSelectProject={handleSelectProject} onEditProject={openEditor} onDeleteProject={handleDeleteProject} onTogglePublish={handleTogglePublish}/> : <div className="p-16 text-center">프로필을 찾을 수 없습니다.<button className="block mx-auto mt-5 underline" onClick={()=>closePanel(tabPaths[activeTab])}>돌아가기</button></div>) : projectId ? (selectedProject ? (
      <PortfolioDetailPage key={selectedProject?.id}
        project={selectedProject}
        onOpenAuthor={openAuthorProfile}
        onClose={closeProject}
        currentUser={currentUser}
        onToggleLike={handleToggleLike}
        onAddComment={handleAddComment}
        onOpenScoutModal={(proj) => setScoutTargetProject(proj)}
        onOpenCoffeeChat={(proj) => setCoffeeChatProject(proj)}
      />

        ) : (
          <div className="py-24 px-6 text-center">
            <h1 className="text-xl font-semibold">게시물을 찾을 수 없습니다.</h1>
            <button onClick={closeProject} className="mt-5 text-[#E6002D] underline">목록으로 돌아가기</button>
          </div>
        )) : <>

        {/* Tab 1: Explore Showcase */}
        {activeTab === 'explore' && (
          <div className="space-y-8">
            <TrendingBanner projects={projects} onSelectProject={handleSelectProject} />
            {/* Gallery Grid */}
            <PortfolioGrid
              onOpenUpload={() => openEditor()}
              projects={projects}
              onSelectProject={handleSelectProject}
              onToggleLike={handleToggleLike}
            />
          </div>
        )}

        {/* Tab 2: Alumni Careers & Scouting */}
        {activeTab === 'careers' && (
          <CareerSection
            jobs={jobs}
            scoutOffers={scoutOffers}
            currentUser={currentUser}
            userProjects={myProjects}
            onApplyJob={handleApplyJob}
            onPostJob={handlePostJob}
            onUpdateScoutStatus={handleUpdateScoutStatus}
          />
        )}

        {/* Coffee chat (demo, browser-local) */}
        {activeTab === 'coffee-chat' && <CoffeeChatSection onJoin={joinCall} />}

        {/* Tab 3: My Portfolio & Profile Management */}
        {activeTab === 'my-portfolio' && (
          <MyPortfolioManager
            currentUser={currentUser}
            myProjects={myProjects}
            scoutOffers={scoutOffers}
            onOpenUpload={() => openEditor()}
            onEditProject={openEditor}
            onDeleteProject={handleDeleteProject}
            onTogglePublish={handleTogglePublish}
            onSelectProject={handleSelectProject}
            onOpenPortalAuth={openProfile}
          />
        )}
        </>}
      </main>

      {/* Global Toast Notification (Apple Capsule Toast) */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1D1D1F]/90 backdrop-blur-md text-white border border-white/10 px-4 py-2.5 rounded-full shadow-[0_12px_24px_rgba(0,0,0,0.18)] text-xs font-medium flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-4 h-4 text-[#E6002D]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Footer (Minimalist Apple Style) */}
      <footer className="border-t border-black/[0.06] bg-white/70 backdrop-blur-md py-8 mt-16 text-xs text-neutral-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col lg:flex-row items-center gap-3 text-center lg:text-left">
            <UniversityBrand />
            <span>서울예술대학교 재학생 및 졸업 동문 전용 창작 포트폴리오 아카이브</span>
          </div>

          <div className="flex items-center gap-3 text-neutral-500 font-normal text-xs">
            <button
              onClick={openProfile}
              className="text-[#E6002D] hover:underline font-medium cursor-pointer"
            >
              내 프로필
            </button>
          </div>
        </div>
      </footer>

      {/* Portfolio Editor (Create / Edit) Modal */}
      <PortfolioEditorModal
        isOpen={isUploadModalOpen}
        onClose={() => closePanel(tabPaths[activeTab])}
        currentUser={currentUser}
        onSave={handleSaveProject}
        initialProject={editingProject}
      />

      {/* Real-Name University Student Portal Auth Modal */}
      <PortalAuthModal
        isOpen={isPortalAuthOpen}
        tab={params.get('editProfile')==='posts'?'posts':params.get('editProfile')==='contact'?'contact':'about'}
        onTabChange={tab=>replacePanel(`${tabPaths[activeTab]}?creator=${encodeURIComponent(currentUser.id)}&editProfile=${tab}`)}
        projects={myProjects}
        onOpenProject={handleSelectProject}
        onEditProject={openEditor}
        onDeleteProject={async id=>{await action({action:'delete',id});}}
        onTogglePublish={async id=>{await action({action:'publish',id});}}
        onClose={() => closePanel(tabPaths[activeTab])}
        currentUser={currentUser}
        onUpdateUser={async (updated) => {
          const data = await action({ action: 'save', kind: 'profiles', item: updated });
          const saved = data.profiles.find((p:UserProfile) => p.id === currentUser.id);
          setCurrentUser(saved); onProfileUpdated(saved);
          showToast('프로필이 저장되었습니다.');
        }}
      />

      {/* Direct Scout Proposal Modal */}
      <ScoutModal
        isOpen={!!scoutTargetProject}
        onClose={() => setScoutTargetProject(null)}
        targetProject={scoutTargetProject}
        currentUser={currentUser}
        onSendScout={handleSendScoutOffer}
      />

      <CoffeeChatModal
        project={coffeeChatProject}
        onClose={() => setCoffeeChatProject(null)}
        onSent={() => { setCoffeeChatProject(null); showToast('커피챗을 신청했습니다. 커피챗 탭에서 확인하세요.'); }}
      />

      {callId && <VideoCallRoom key={callId} chatId={callId} currentUser={currentUser} onLeave={() => closePanel(tabPaths[activeTab])} />}
    </div>
  );
}

