import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  CalendarPlus,
  Clock,
  Download,
  ExternalLink,
  Heart,
  MessageSquare,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X
} from 'lucide-react'
import {
  BackButton,
  Badge,
  Button,
  CachedImage,
  Carousel,
  Icon,
  Panel,
  TabPanel,
  Tabs,
  UpdateComponent
} from 'frontend/components/UI'
import {
  Modal,
  ModalContent,
  ModalFooter,
  ModalHeader
} from 'frontend/components/UI/Modal'
import type { CarouselImage } from 'frontend/components/UI/Carousel'
import type { TabItem } from 'frontend/components/UI/Tabs'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'
import type {
  SteamWorkshopAction,
  SteamWorkshopChange,
  SteamWorkshopComment,
  SteamWorkshopItem,
  SteamWorkshopItemPage
} from 'common/types/steam'
import BBCode from '../bbcode'
import WorkshopCard from '../components/WorkshopCard'
import useWorkshopStatus from '../useWorkshopStatus'
import 'frontend/screens/Game/GamePage/index.css'
import 'frontend/screens/Discounts/index.scss'
import './index.css'

type ItemTab = 'description' | 'items' | 'requirements' | 'changes' | 'comments'

const PAGE = 20

const ITEM_LINK =
  /steamcommunity\.com\/(?:sharedfiles|workshop)\/filedetails\/?\?(?:[^#]*&)?id=(\d+)/i
const AUTHOR_LINK =
  /steamcommunity\.com\/(?:id|profiles)\/([\w-]+)\/myworkshopfiles\/?(?:\?(?:[^#]*&)?appid=(\d+))?/i
const STEAM_LINK = /^https?:\/\/([a-z0-9-]+\.)*steam(community|powered)\.com\//i

const compactNumber = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1
})

const formatDate = (unix?: number) =>
  unix
    ? new Date(unix * 1000).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })
    : undefined

/** Remount per item so state resets. */
export default function WorkshopItemRoute() {
  const { itemId = '' } = useParams()
  return <WorkshopItemPage key={itemId} />
}

function WorkshopItemPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { appName = '', itemId = '' } = useParams()

  const [page, setPage] = useState<SteamWorkshopItemPage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<ItemTab>('description')
  const [notice, setNotice] = useState<string | null>(null)
  const [backgroundFailed, setBackgroundFailed] = useState(false)

  const [vote, setVote] = useState<'up' | 'down' | undefined>()
  const [favorited, setFavorited] = useState(false)
  const [pending, setPending] = useState<'vote' | 'favorite' | null>(null)

  const [changes, setChanges] = useState<SteamWorkshopChange[]>([])
  const [changesTotal, setChangesTotal] = useState(0)
  const [changesLoading, setChangesLoading] = useState(false)

  const [comments, setComments] = useState<SteamWorkshopComment[]>([])
  const [commentsTotal, setCommentsTotal] = useState(0)
  const [canPost, setCanPost] = useState(true)
  const [commentsLoaded, setCommentsLoaded] = useState(false)
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [posting, setPosting] = useState(false)
  const [pendingLink, setPendingLink] = useState<string | null>(null)

  const { status, busy, runAction } = useWorkshopStatus(appName)

  // Steam lets only owners rate
  const [familyShared, setFamilyShared] = useState(false)
  useEffect(() => {
    void window.api
      .getGameInfo(appName, 'steam')
      .then((info) => setFamilyShared(!!info?.isFamilyShare))
      .catch(() => setFamilyShared(false))
  }, [appName])

  const deniedMessage = (action: 'vote' | 'favorite' | 'comment') => {
    switch (action) {
      case 'vote':
        return t(
          'workshop.item.deniedVote',
          'Steam only lets owners of the game rate Workshop items.'
        )
      case 'comment':
        return t(
          'workshop.item.deniedComment',
          'Steam did not allow this comment. Your account may not be allowed to comment on this item.'
        )
      default:
        return t('workshop.item.denied', 'Steam did not allow this action.')
    }
  }

  useEffect(() => {
    let cancelled = false
    window.api
      .getSteamWorkshopItemPage(itemId)
      .then((result) => {
        if (cancelled) return
        setPage(result)
        setVote(result.userVote)
        setFavorited(result.favorited)
        setChanges(result.changes)
        setChangesTotal(result.changesTotal)
        setCommentsTotal(result.commentsTotal)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        window.api.logError(`Workshop item failed: ${String(err)}`)
        setError(
          t(
            'workshop.item.error',
            'Could not load this Workshop item. Make sure you are logged in to Steam.'
          )
        )
      })
    return () => {
      cancelled = true
    }
  }, [itemId, t])

  const loadComments = useCallback(
    async (start: number) => {
      setCommentsLoading(true)
      try {
        const result = await window.api.getSteamWorkshopComments(
          itemId,
          start,
          PAGE
        )
        setComments((prev) =>
          start === 0 ? result.comments : [...prev, ...result.comments]
        )
        setCommentsTotal(result.total)
        setCanPost(result.canPost)
        setCommentsLoaded(true)
      } catch (err) {
        window.api.logError(`Workshop comments failed: ${String(err)}`)
        setNotice(t('workshop.item.commentsError', 'Could not load comments.'))
      } finally {
        setCommentsLoading(false)
      }
    },
    [itemId, t]
  )

  useEffect(() => {
    if (tab === 'comments' && !commentsLoaded) void loadComments(0)
  }, [tab, commentsLoaded, loadComments])

  const loadMoreChanges = async () => {
    setChangesLoading(true)
    try {
      const result = await window.api.getSteamWorkshopChanges(
        itemId,
        changes.length,
        PAGE
      )
      setChanges((prev) => [...prev, ...result.changes])
      setChangesTotal(result.total)
    } catch (err) {
      window.api.logError(`Workshop changes failed: ${String(err)}`)
    } finally {
      setChangesLoading(false)
    }
  }

  const openInHeroic = useCallback(
    (url: string) =>
      void navigate(`/store-page?store-url=${encodeURIComponent(url)}`),
    [navigate]
  )

  // Other sites need a warning first
  const openLink = useCallback(
    (url: string) => {
      const item = ITEM_LINK.exec(url)
      if (item) {
        void navigate(`/workshop/${appName}/item/${item[1]}`)
        return
      }
      const author = AUTHOR_LINK.exec(url)
      if (author) {
        void navigate(`/workshop/${author[2] ?? appName}/author/${author[1]}`)
      } else if (STEAM_LINK.test(url)) {
        openInHeroic(url)
      } else {
        setPendingLink(url)
      }
    },
    [appName, navigate, openInHeroic]
  )

  const handleVote = async (up: boolean) => {
    const next = up ? 'up' : 'down'
    if (vote === next || pending) return
    const previous = vote
    setVote(next)
    setPending('vote')
    const result = await window.api.voteSteamWorkshopItem(itemId, up)
    setPending(null)
    if (result.status === 'error') {
      setVote(previous)
      setNotice(result.denied ? deniedMessage('vote') : (result.error ?? ''))
    }
  }

  const handleFavorite = async () => {
    if (pending) return
    const next = !favorited
    setFavorited(next)
    setPending('favorite')
    const result = await window.api.setSteamWorkshopFavorite(itemId, next)
    setPending(null)
    if (result.status === 'error') {
      setFavorited(!next)
      setNotice(
        result.denied ? deniedMessage('favorite') : (result.error ?? '')
      )
    }
  }

  const handleAction = async (
    target: SteamWorkshopItem,
    action: SteamWorkshopAction
  ) => {
    setNotice(null)
    const failure = await runAction(target, action)
    if (failure !== null) {
      setNotice(
        t('workshop.actionError', '{{title}}: {{error}}', {
          title: target.title,
          error: failure
        })
      )
    }
  }

  const postComment = async () => {
    const text = draft.trim()
    if (!text || posting) return
    setPosting(true)
    const result = await window.api.postSteamWorkshopComment(itemId, text)
    setPosting(false)
    if (result.status === 'error') {
      setNotice(result.denied ? deniedMessage('comment') : (result.error ?? ''))
      return
    }
    setDraft('')
    await loadComments(0)
  }

  const images = useMemo<CarouselImage[]>(
    () =>
      (page?.media ?? []).flatMap((m, index) =>
        m.kind === 'image' && m.url
          ? [
              {
                src: m.url,
                alt: t('workshop.item.screenshot', 'Screenshot {{index}}', {
                  index: index + 1
                })
              }
            ]
          : []
      ),
    [page, t]
  )
  const videos = (page?.media ?? []).filter(
    (m) => m.kind === 'video' && m.youtubeId
  )

  const backTo = `/workshop/${appName}`
  const back = (
    <BackButton
      className="gamePage__back"
      to={backTo}
      label={t('workshop.item.back', 'Back to Workshop')}
      iconOnly
      onClick={(event) => {
        const idx = (window.history.state as { idx?: number } | null)?.idx
        if (idx) {
          event.preventDefault()
          void navigate(-1)
        }
      }}
    />
  )

  if (error) {
    return (
      <div className="gameConfigContainer">
        <div className="gamePage__scroller">
          {back}
          <p className="discountsScreen__message">{error}</p>
        </div>
      </div>
    )
  }
  if (!page) return <UpdateComponent />

  const { item } = page
  const itemStatus = status.get(item.id)
  const itemBusy = busy.get(item.id)
  const installed = !!itemStatus?.installed
  const hasRequirements =
    page.requiredItems.length > 0 || page.requiredApps.length > 0
  const steamUrl = `https://steamcommunity.com/sharedfiles/filedetails/?id=${item.id}`

  const tabs: TabItem<ItemTab>[] = [
    {
      value: 'description',
      label: t('workshop.item.description', 'Description')
    }
  ]
  if (page.collectionItems.length > 0) {
    tabs.push({
      value: 'items',
      label: t('workshop.item.collectionItems', 'Items ({{count}})', {
        count: page.collectionItems.length
      })
    })
  }
  if (hasRequirements) {
    tabs.push({
      value: 'requirements',
      label: t('workshop.item.requirements', 'Requirements')
    })
  }
  tabs.push(
    {
      value: 'changes',
      label: t('workshop.item.changes', 'Change notes ({{count}})', {
        count: changesTotal
      })
    },
    {
      value: 'comments',
      label: t('workshop.item.comments', 'Comments ({{count}})', {
        count: commentsTotal
      })
    }
  )

  const busyLabel =
    itemBusy &&
    (itemBusy.action === 'uninstall' || itemBusy.action === 'unsubscribe'
      ? t('workshop.busy.uninstall', 'Removing')
      : itemBusy.percent !== undefined
        ? t('workshop.busy.installPercent', 'Installing {{percent}}%', {
            percent: Math.floor(itemBusy.percent)
          })
        : t('workshop.busy.install', 'Installing'))

  const installButton = itemBusy ? (
    <Button variant="primary" disabled>
      {busyLabel}
    </Button>
  ) : !installed ? (
    <Button
      variant="primary"
      icon={<Icon glyph={Download} size="md" />}
      onClick={() => void handleAction(item, 'subscribe')}
    >
      {t('workshop.action.install', 'Install')}
    </Button>
  ) : itemStatus?.updateAvailable ? (
    <Button
      variant="primary"
      icon={<Icon glyph={RefreshCw} size="md" />}
      onClick={() => void handleAction(item, 'install')}
    >
      {t('workshop.action.update', 'Update')}
    </Button>
  ) : (
    <Button
      variant="danger"
      icon={<Icon glyph={Trash2} size="md" />}
      onClick={() => void handleAction(item, 'uninstall')}
    >
      {t('workshop.action.uninstall', 'Uninstall')}
    </Button>
  )

  const familyShareHint = t(
    'workshop.item.familyShareVote',
    'Family Sharing copies cannot rate Workshop items'
  )

  const background = images[0]?.src
  const downloads = item.downloads ?? item.subscriptions

  return (
    <div className="gameConfigContainer workshopItem">
      {background && !backgroundFailed && (
        <CachedImage
          src={background}
          className="backgroundImage workshopItem__background"
          onFinalError={() => setBackgroundFailed(true)}
        />
      )}
      <div className="gamePage__scrim" />

      <div className="gamePage__scroller">
        {back}

        <div className="gamePage__content">
          <section className="gamePage__hero">
            <div className="gamePage__heroMain">
              <h1 className="gamePage__title">{item.title}</h1>
              {item.author && (
                <button
                  type="button"
                  className="workshopItem__author"
                  onClick={() =>
                    item.authorId &&
                    openLink(
                      `https://steamcommunity.com/profiles/${item.authorId}/myworkshopfiles/`
                    )
                  }
                >
                  {t('workshop.byAuthor', 'by {{author}}', {
                    author: item.author
                  })}
                </button>
              )}

              <ul className="workshopItem__stats">
                {item.rating !== undefined && (
                  <li
                    title={t('workshop.votes', '{{count}} votes', {
                      count: item.votes ?? 0
                    })}
                  >
                    <span className="discountCard__scoreStar">★</span>
                    {item.rating.toFixed(1)}
                  </li>
                )}
                {downloads !== undefined && downloads > 0 && (
                  <li
                    title={t('workshop.downloads', '{{count}} downloads', {
                      count: downloads
                    })}
                  >
                    <Icon glyph={Download} size="sm" />
                    {compactNumber.format(downloads)}
                  </li>
                )}
                {item.favorited !== undefined && item.favorited > 0 && (
                  <li
                    title={t(
                      'workshop.item.favorites',
                      '{{count}} favourites',
                      {
                        count: item.favorited
                      }
                    )}
                  >
                    <Icon glyph={Heart} size="sm" />
                    {compactNumber.format(item.favorited)}
                  </li>
                )}
                {item.timeUpdated > 0 && (
                  <li
                    title={t('workshop.updated', 'Updated {{date}}', {
                      date: formatDate(item.timeUpdated)
                    })}
                  >
                    <Icon glyph={Clock} size="sm" />
                    {formatDate(item.timeUpdated)}
                  </li>
                )}
                {item.timeCreated !== undefined && (
                  <li
                    title={t('workshop.item.created', 'Posted {{date}}', {
                      date: formatDate(item.timeCreated)
                    })}
                  >
                    <Icon glyph={CalendarPlus} size="sm" />
                    {formatDate(item.timeCreated)}
                  </li>
                )}
              </ul>

              {item.tags.length > 0 && (
                <div className="workshopItem__tags">
                  {item.tags.map((tag) => (
                    <Badge key={tag} variant="neutral" onOverlay>
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="gameActions workshopItem__actions">
                {installButton}
                {itemStatus?.subscribed && !itemBusy && (
                  <Button
                    variant="ghost"
                    icon={<Icon glyph={X} size="md" />}
                    onClick={() => void handleAction(item, 'unsubscribe')}
                  >
                    {t('workshop.action.unsubscribe', 'Unsubscribe')}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  aria-pressed={vote === 'up'}
                  className={vote === 'up' ? 'workshopItem__voted' : ''}
                  disabled={pending !== null || familyShared}
                  title={
                    familyShared
                      ? familyShareHint
                      : t('workshop.item.voteUp', 'Rate up')
                  }
                  aria-label={t('workshop.item.voteUp', 'Rate up')}
                  onClick={() => void handleVote(true)}
                  icon={
                    <Icon
                      glyph={ThumbsUp}
                      size="lg"
                      fill={vote === 'up' ? 'currentColor' : 'none'}
                    />
                  }
                />
                <Button
                  variant="ghost"
                  aria-pressed={vote === 'down'}
                  className={vote === 'down' ? 'workshopItem__voted' : ''}
                  disabled={pending !== null || familyShared}
                  title={
                    familyShared
                      ? familyShareHint
                      : t('workshop.item.voteDown', 'Rate down')
                  }
                  aria-label={t('workshop.item.voteDown', 'Rate down')}
                  onClick={() => void handleVote(false)}
                  icon={
                    <Icon
                      glyph={ThumbsDown}
                      size="lg"
                      fill={vote === 'down' ? 'currentColor' : 'none'}
                    />
                  }
                />
                <Button
                  variant="ghost"
                  aria-pressed={favorited}
                  disabled={pending !== null}
                  title={
                    favorited
                      ? t('workshop.item.unfavorite', 'Remove from favourites')
                      : t('workshop.item.favorite', 'Add to favourites')
                  }
                  aria-label={
                    favorited
                      ? t('workshop.item.unfavorite', 'Remove from favourites')
                      : t('workshop.item.favorite', 'Add to favourites')
                  }
                  onClick={() => void handleFavorite()}
                  icon={
                    <Icon
                      glyph={Heart}
                      size="lg"
                      fill={favorited ? 'currentColor' : 'none'}
                    />
                  }
                />
                <Button
                  variant="ghost"
                  title={t('workshop.item.openOnSteam', 'Open on Steam')}
                  aria-label={t('workshop.item.openOnSteam', 'Open on Steam')}
                  onClick={() => openLink(steamUrl)}
                  icon={<Icon glyph={ExternalLink} size="lg" />}
                />
              </div>

              {familyShared && (
                <p className="workshopItem__hint">{familyShareHint}</p>
              )}
              {notice && <p className="workshopItem__notice">{notice}</p>}
            </div>

            <Carousel
              className="gamePage__media"
              images={images}
              label={t('workshop.item.media', 'Screenshots')}
              placeholder={<HeroicIcon role="img" aria-hidden="true" />}
            />
          </section>

          <Panel tone="glass" padding="lg" className="gamePage__tabs">
            <Tabs
              items={tabs}
              value={tab}
              onChange={setTab}
              aria-label={t('workshop.item.tabs', 'Workshop item')}
            />

            <TabPanel value={tab} index="description">
              {page.description ? (
                <BBCode
                  source={page.description}
                  onLink={openLink}
                  spoilerLabel={t('workshop.item.spoiler', 'Spoiler')}
                />
              ) : (
                <p className="workshopItem__empty">
                  {t('workshop.item.noDescription', 'No description.')}
                </p>
              )}
              {videos.length > 0 && (
                <div className="workshopItem__videos">
                  {videos.map((video) => (
                    <button
                      key={video.youtubeId}
                      type="button"
                      className="workshopItem__video"
                      title={t('workshop.item.playVideo', 'Play video')}
                      onClick={() =>
                        openLink(
                          `https://www.youtube.com/watch?v=${video.youtubeId}`
                        )
                      }
                    >
                      <img
                        src={`https://img.youtube.com/vi/${video.youtubeId}/hqdefault.jpg`}
                        alt=""
                        loading="lazy"
                      />
                    </button>
                  ))}
                </div>
              )}
            </TabPanel>

            {page.collectionItems.length > 0 && (
              <TabPanel value={tab} index="items">
                <div className="discountsScreen__grid">
                  {page.collectionItems.map((member) => (
                    <WorkshopCard
                      key={member.id}
                      appId={appName}
                      item={member}
                      status={status.get(member.id)}
                      busy={busy.get(member.id)}
                      onAction={(target, action) =>
                        void handleAction(target, action)
                      }
                    />
                  ))}
                </div>
              </TabPanel>
            )}

            {hasRequirements && (
              <TabPanel value={tab} index="requirements">
                {page.requiredApps.length > 0 && (
                  <>
                    <h3 className="workshopItem__heading">
                      {t('workshop.item.requiredDlc', 'Required DLC')}
                    </h3>
                    <ul className="workshopItem__dlcs">
                      {page.requiredApps.map((app) => (
                        <li key={app.appId}>
                          <button
                            type="button"
                            onClick={() =>
                              openLink(
                                `https://store.steampowered.com/app/${app.appId}`
                              )
                            }
                          >
                            {app.name ?? app.appId}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {page.requiredItems.length > 0 && (
                  <>
                    <h3 className="workshopItem__heading">
                      {t('workshop.item.requiredItems', 'Required items')}
                    </h3>
                    <div className="discountsScreen__grid">
                      {page.requiredItems.map((required) => (
                        <WorkshopCard
                          key={required.id}
                          appId={appName}
                          item={required}
                          status={status.get(required.id)}
                          busy={busy.get(required.id)}
                          onAction={(target, action) =>
                            void handleAction(target, action)
                          }
                        />
                      ))}
                    </div>
                  </>
                )}
              </TabPanel>
            )}

            <TabPanel value={tab} index="changes">
              {changes.length === 0 ? (
                <p className="workshopItem__empty">
                  {t('workshop.item.noChanges', 'No change notes.')}
                </p>
              ) : (
                <ol className="workshopItem__changes">
                  {changes.map((change, index) => (
                    <li key={`${change.timestamp}-${index}`}>
                      <time>{formatDate(change.timestamp)}</time>
                      {change.description ? (
                        <BBCode source={change.description} onLink={openLink} />
                      ) : (
                        <p className="workshopItem__empty">
                          {t('workshop.item.noChangeText', 'No notes.')}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
              {changes.length < changesTotal && (
                <Button
                  variant="secondary"
                  disabled={changesLoading}
                  onClick={() => void loadMoreChanges()}
                >
                  {t('workshop.item.loadMore', 'Load more')}
                </Button>
              )}
            </TabPanel>

            <TabPanel value={tab} index="comments">
              {canPost && (
                <form
                  className="workshopItem__compose"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void postComment()
                  }}
                >
                  <textarea
                    className="workshopItem__textarea"
                    value={draft}
                    maxLength={1000}
                    rows={3}
                    placeholder={t(
                      'workshop.item.commentPlaceholder',
                      'Add a comment'
                    )}
                    aria-label={t(
                      'workshop.item.commentPlaceholder',
                      'Add a comment'
                    )}
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={!draft.trim() || posting}
                    icon={<Icon glyph={MessageSquare} size="md" />}
                  >
                    {t('workshop.item.postComment', 'Post comment')}
                  </Button>
                </form>
              )}

              {commentsLoading && comments.length === 0 ? (
                <UpdateComponent inline />
              ) : comments.length === 0 ? (
                <p className="workshopItem__empty">
                  {t('workshop.item.noComments', 'No comments yet.')}
                </p>
              ) : (
                <ul className="workshopItem__comments">
                  {comments.map((comment, index) => (
                    <li
                      key={`${comment.timestamp}-${index}`}
                      className="workshopItem__comment"
                    >
                      {comment.authorAvatar ? (
                        <CachedImage
                          src={comment.authorAvatar}
                          className="workshopItem__avatar"
                          alt=""
                        />
                      ) : (
                        <span className="workshopItem__avatar" />
                      )}
                      <div className="workshopItem__commentBody">
                        <div className="workshopItem__commentMeta">
                          <button
                            type="button"
                            className="workshopItem__commentAuthor"
                            onClick={() =>
                              comment.authorId &&
                              openLink(
                                `https://steamcommunity.com/profiles/${comment.authorId}`
                              )
                            }
                          >
                            {comment.authorName ??
                              t('workshop.item.steamUser', 'Steam user')}
                          </button>
                          <time>{formatDate(comment.timestamp)}</time>
                          {comment.upvotes > 0 && (
                            <span className="workshopItem__upvotes">
                              <Icon glyph={ThumbsUp} size="xs" />
                              {comment.upvotes}
                            </span>
                          )}
                        </div>
                        <BBCode source={comment.text} onLink={openLink} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {comments.length > 0 && comments.length < commentsTotal && (
                <Button
                  variant="secondary"
                  disabled={commentsLoading}
                  onClick={() => void loadComments(comments.length)}
                >
                  {t('workshop.item.loadMore', 'Load more')}
                </Button>
              )}
            </TabPanel>
          </Panel>
        </div>
      </div>

      {pendingLink && (
        <Modal onClose={() => setPendingLink(null)} size="sm">
          <ModalHeader>
            {t('workshop.item.externalTitle', 'Leaving the Workshop')}
          </ModalHeader>
          <ModalContent className="workshopItem__external">
            <p>
              {t(
                'workshop.item.externalWarning',
                'This link redirects to an external website that is not related to Heroic. Only continue if you trust it.'
              )}
            </p>
            <code className="workshopItem__externalUrl">{pendingLink}</code>
          </ModalContent>
          <ModalFooter>
            <Button
              onClick={() => {
                const url = pendingLink
                setPendingLink(null)
                openInHeroic(url)
              }}
            >
              {t('button.continue', 'Continue')}
            </Button>
            <Button variant="secondary" onClick={() => setPendingLink(null)}>
              {t('button.cancel', 'Cancel')}
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </div>
  )
}
