import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { BackButton, UpdateComponent } from 'frontend/components/UI'
import type {
  SteamWorkshopAction,
  SteamWorkshopItem,
  SteamWorkshopUserFiles
} from 'common/types/steam'
import DiscountPagination from 'frontend/screens/Discounts/components/DiscountPagination'
import WorkshopCard from '../components/WorkshopCard'
import useWorkshopStatus from '../useWorkshopStatus'
import 'frontend/screens/Discounts/index.scss'
import '../index.scss'
import './index.css'

const PAGE_SIZE = 30

/** One author's items, like collections. */
export default function WorkshopAuthorPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { appName = '', profile = '' } = useParams()
  const { status, busy, runAction } = useWorkshopStatus(appName)

  const [page, setPage] = useState(1)
  const [result, setResult] = useState<SteamWorkshopUserFiles | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    setResult(null)
    try {
      setResult(
        await window.api.getSteamWorkshopUserFiles(
          profile,
          appName,
          page,
          PAGE_SIZE
        )
      )
    } catch (err) {
      setError(String(err))
    }
  }, [profile, appName, page])

  useEffect(() => {
    void load()
  }, [load])

  const handleAction = async (
    item: SteamWorkshopItem,
    action: SteamWorkshopAction
  ) => {
    setActionError(null)
    const failure = await runAction(item, action)
    if (failure !== null) {
      setActionError(
        t('workshop.actionError', '{{title}}: {{error}}', {
          title: item.title,
          error: failure
        })
      )
    }
  }

  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / PAGE_SIZE))
  const author = result?.author ?? profile

  return (
    <div className="discountsScreen workshopScreen workshopAuthor">
      <div className="discountsScreen__topbar">
        <h2 className="discountsScreen__header workshopScreen__header">
          <BackButton
            to={`/workshop/${appName}`}
            label={t('workshop.back', 'Back')}
            iconOnly
            onClick={(event) => {
              const idx = (window.history.state as { idx?: number } | null)?.idx
              if (idx) {
                event.preventDefault()
                void navigate(-1)
              }
            }}
          />
          {result?.avatar && (
            <img
              className="workshopAuthor__avatar"
              src={result.avatar}
              alt=""
              referrerPolicy="no-referrer"
            />
          )}
          {t('workshop.author.title', 'Workshop items by {{author}}', {
            author
          })}
        </h2>
      </div>

      <div className="discountsScreen__main workshopAuthor__main">
        {actionError && (
          <p className="discountsScreen__message workshopScreen__error">
            {actionError}
          </p>
        )}
        {error ? (
          <p className="discountsScreen__message">{error}</p>
        ) : !result ? (
          <UpdateComponent
            message={t('workshop.loading', 'Loading Workshop items...')}
          />
        ) : result.items.length === 0 ? (
          <p className="discountsScreen__message">
            {t('workshop.author.empty', 'No Workshop items for this game.')}
          </p>
        ) : (
          <>
            <p className="workshopScreen__count">
              {t('workshop.total', '{{count}} items', {
                count: result.total
              })}
            </p>
            <div className="discountsScreen__grid">
              {result.items.map((item) => (
                <WorkshopCard
                  key={item.id}
                  appId={appName}
                  item={item}
                  status={status.get(item.id)}
                  busy={busy.get(item.id)}
                  onAction={(target, action) =>
                    void handleAction(target, action)
                  }
                />
              ))}
            </div>
            <DiscountPagination
              page={Math.min(page, totalPages)}
              totalPages={totalPages}
              onChange={setPage}
            />
          </>
        )}
      </div>
    </div>
  )
}
