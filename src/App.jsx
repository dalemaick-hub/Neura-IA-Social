import { Heart } from 'lucide-react'
import { initialPosts, initialMetrics } from './data/initialPosts'
import { useLocalStorage } from './hooks/useLocalStorage'
import { toIsoDate, formatShortDate } from './utils/date'
import { Sidebar } from './components/Sidebar'
import { Header } from './components/Header'
import { Dashboard } from './components/Dashboard'
import { ContentPage } from './components/ContentPage'
import './App.css'

export default function App() {
  const [active, setActive] = useLocalStorage('neura_active_view', 'Dashboard')
  const [posts, setPosts] = useLocalStorage('neura_posts', initialPosts)
  const [lunaPhoto, setLunaPhoto] = useLocalStorage('neura_luna_photo', '')
  const [metrics, setMetrics] = useLocalStorage('neura_real_metrics', initialMetrics)

  function handleQuickCreate() {
    const newPost = {
      id: Date.now(),
      title: 'Nueva idea por desarrollar',
      type: active === 'Reels' ? 'Reel' : 'Imagen',
      category: 'Motivación',
      status: 'Borrador',
      date: formatShortDate(toIsoDate()),
      scheduledDate: toIsoDate(),
      color: active === 'Reels' ? 'blue' : 'purple',
      imageUrl: '',
      copy: '',
      hashtags: '#motivacion #taviis21 #neurasocial',
      script: ''
    }
    setPosts(current => [newPost, ...current])
    setActive('Publicaciones')
  }

  function handleCreatePost(newPost) {
    setPosts(current => [newPost, ...current])
  }

  function handleCreateBatchPosts(newPostsList) {
    setPosts(current => [...newPostsList, ...current])
  }

  function handleUpdatePost(postId, updatedFields) {
    setPosts(current =>
      current.map(post => (post.id === postId ? { ...post, ...updatedFields } : post))
    )
  }

  function handleDeletePost(postId) {
    setPosts(current => current.filter(post => post.id !== postId))
  }

  return (
    <div className="app-shell">
      <Sidebar active={active} setActive={setActive} />
      <main className="main-area">
        <Header active={active} />
        <div className="page-content">
          {active === 'Dashboard' ? (
            <Dashboard
              posts={posts}
              setActive={setActive}
              addPost={handleQuickCreate}
              lunaPhoto={lunaPhoto}
              setLunaPhoto={setLunaPhoto}
              metrics={metrics}
            />
          ) : (
            <ContentPage
              active={active}
              posts={posts}
              onCreatePost={handleCreatePost}
              onCreateBatchPosts={handleCreateBatchPosts}
              onUpdatePost={handleUpdatePost}
              onDeletePost={handleDeletePost}
              metrics={metrics}
              onSaveMetrics={setMetrics}
              onNavigate={setActive}
            />
          )}
          <footer className="footer">
            <span>NEURA SOCIAL © 2026 · @taviis21</span>
            <span>Made with <Heart size={12} /> and a little magic by Luna</span>
          </footer>
        </div>
      </main>
    </div>
  )
}




