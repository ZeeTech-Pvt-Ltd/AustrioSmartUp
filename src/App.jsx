import { createContext, useContext, useEffect } from 'react'
import { Outlet, useLocation, useSearchParams } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import { DEFAULT_OFFER_NAME, SITE_NAME } from './data/content'

// Campaign context: the ?f= keyword param names the brand shown on the
// page and is sent as offerName with every lead. &subid= tags the source.
export const CampaignContext = createContext({
  brand: SITE_NAME,
  offerName: DEFAULT_OFFER_NAME,
  subid: '',
})

export function useCampaign() {
  return useContext(CampaignContext)
}

// On navigation, jump to the #hash target if there is one, else top.
function ScrollManager() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (hash) {
      const el = document.querySelector(hash)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' })
        return
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [pathname, hash])
  return null
}

// Display name for a keyword: the raw ?f= value stays in the URL and is
// sent as offerName, but on the page hyphens become spaces and each word
// is capitalised, with common suffixes uppercased (trader-ai -> Trader AI).
const displayName = (f) =>
  f
    .split('-')
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(' ')
    .replace(/\bAi\b/g, 'AI')
    .replace(/\bBtc\b/g, 'BTC')
    .replace(/\bAt\b/g, 'AT')

// Offer-name suffix from the referring site: each traffic source tags
// leads with its own code so the pipeline can attribute them per partner.
// Falls back to -LP for direct and unknown referrals. localhost entries
// let a local copy of the partner site be tested end-to-end.
const REFERRER_SUFFIXES = [
  { hosts: ['traderai.ai', 'www.traderai.ai', 'localhost', '127.0.0.1'], suffix: '-TAI' },
  { hosts: ['ai-trading-platform.com', 'www.ai-trading-platform.com'], suffix: '-ATP' },
]

const SESSION_SUFFIX_KEY = 'offer-suffix'

const persistSuffix = (suffix) => {
  try {
    sessionStorage.setItem(SESSION_SUFFIX_KEY, suffix)
  } catch {
    // storage unavailable - the suffix still applies for this render
  }
}

const referrerSuffix = (src) => {
  // 1. Explicit &src=TAI/ATP param wins - deterministic attribution for
  //    ad networks and in-app browsers that strip the referrer.
  if (src) {
    const explicit = REFERRER_SUFFIXES.find((r) => r.suffix === `-${src}`)?.suffix
    if (explicit) {
      persistSuffix(explicit)
      return explicit
    }
  }

  // 2. The referring host, matched without its port (hostname).
  let hostname = ''
  try {
    hostname = new URL(document.referrer).hostname.toLowerCase()
  } catch {
    hostname = ''
  }
  const fromReferrer = hostname
    ? REFERRER_SUFFIXES.find((r) => r.hosts.includes(hostname))?.suffix
    : undefined
  if (fromReferrer) {
    // Remember the partner code for the whole tab session, so every
    // keyword page and form in the visit keeps the attribution even if
    // a later navigation drops the referrer.
    persistSuffix(fromReferrer)
    return fromReferrer
  }

  // 3. Previously detected partner code for this tab session, else -LP.
  try {
    return sessionStorage.getItem(SESSION_SUFFIX_KEY) || '-LP'
  } catch {
    return '-LP'
  }
}

export default function App() {
  const [searchParams] = useSearchParams()
  const f = searchParams.get('f')?.trim() || ''
  const subid = searchParams.get('subid')?.trim() || ''
  const src = searchParams.get('src')?.trim().toUpperCase() || ''
  // Canonical keyword: hyphens in the URL (never %20), spaces on the page.
  const keyword = f.replaceAll(' ', '-')
  const brand = keyword ? displayName(keyword) : SITE_NAME

  // If a visitor lands with spaces in ?f=, rewrite the address bar to the
  // hyphenated form so the URL reads ?f=Vinty-AI instead of ?f=Vinty%20AI.
  useEffect(() => {
    if (f && f !== keyword) {
      const params = new URLSearchParams(searchParams)
      params.set('f', keyword)
      window.history.replaceState(null, '', `?${params.toString()}`)
    }
  }, [f, keyword, searchParams])

  // Each keyword lands on the same page: brand display and offerName both
  // follow the ?f= param, so leads are tagged per keyword. The offer name
  // sent to the pipeline is keyword + the referring site's suffix
  // (trader-ai via traderai.ai -> trader-ai-TAI, via ai-trading-platform
  // -> trader-ai-ATP, anywhere else -> trader-ai-LP). Direct visits
  // without a keyword use the default offer.
  const campaign = {
    brand,
    offerName: keyword ? `${keyword}${referrerSuffix(src)}` : DEFAULT_OFFER_NAME,
    subid,
  }

  useEffect(() => {
    document.title = `${brand} - Smart Trading Made Simple`

    // Meta descriptions follow the active keyword too, so each landing
    // URL carries its own SEO text (homepage falls back to Austrio Smart Up).
    const desc = document.querySelector('meta[name="description"]')
    if (desc) {
      desc.setAttribute(
        'content',
        `${brand} analyses global markets in real time and shows you when to enter. Register free, talk to a personal manager, and start your first trade.`,
      )
    }
    const og = document.querySelector('meta[property="og:description"]')
    if (og) {
      og.setAttribute(
        'content',
        `Register free and get a personal manager. ${brand} analyses 50+ market factors every second.`,
      )
    }

    // Canonical and og:url are self-referencing: exactly the visited URL,
    // so SEO audits never flag the page as canonicalised elsewhere.
    const canonical = document.querySelector('link[rel="canonical"]')
    if (canonical) canonical.setAttribute('href', window.location.href)
    const ogUrl = document.querySelector('meta[property="og:url"]')
    if (ogUrl) ogUrl.setAttribute('content', window.location.href)
    const twTitle = document.querySelector('meta[name="twitter:title"]')
    if (twTitle) twTitle.setAttribute('content', `${brand} - Smart Trading Made Simple`)
    const twDesc = document.querySelector('meta[name="twitter:description"]')
    if (twDesc) {
      twDesc.setAttribute(
        'content',
        `Register free and get a personal manager. ${brand} analyses 50+ market factors every second.`,
      )
    }
  }, [brand, keyword])

  return (
    <CampaignContext.Provider value={campaign}>
      <ScrollManager />
      <Navbar />
      <Outlet />
      <Footer />
    </CampaignContext.Provider>
  )
}
