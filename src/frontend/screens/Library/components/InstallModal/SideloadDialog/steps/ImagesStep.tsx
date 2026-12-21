import { useEffect, useState } from 'react'
import axios from 'axios'
import { SectionHeader } from 'frontend/components/UI'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ArtworkFields from 'frontend/components/Sideload/ArtworkFields'

type Props = {
  backdropClick: () => void
  title: string
  hasSgdbKey: boolean
  imageUrl: string
  heroUrl: string
  setImageUrl: (val: string) => void
  setHeroUrl: (val: string) => void
}

export default function ImagesStep({
  backdropClick,
  title,
  imageUrl,
  setImageUrl,
  heroUrl,
  setHeroUrl,
  hasSgdbKey
}: Props) {
  const { t } = useTranslation('gamepage')

  const [searching, setSearching] = useState(false)

  const navigate = useNavigate()
  const goToAdvancedSettings = () => {
    backdropClick()
    navigate('/settings/advanced')
  }

  useEffect(() => {
    searchImage()
  }, [])

  async function searchImage() {
    if (hasSgdbKey) {
      return
    }
    setSearching(true)

    try {
      const response = await axios.get(
        `https://steamgrid.usebottles.com/api/search/${title}`,
        { timeout: 3500 }
      )

      if (response.status === 200) {
        const steamGridImage = response.data as string

        if (steamGridImage && steamGridImage.startsWith('http')) {
          setImageUrl(steamGridImage)
        }
      } else {
        throw new Error('Fetch failed')
      }
    } catch (error) {
      window.api.logError(`${error}`)
    } finally {
      setSearching(false)
    }
  }

  const shouldOpenPicker = hasSgdbKey && !imageUrl

  return (
    <ArtworkFields
      title={title}
      imageUrl={imageUrl}
      heroUrl={heroUrl}
      setImageUrl={setImageUrl}
      setHeroUrl={setHeroUrl}
      hasSgdbKey={hasSgdbKey}
      onAdvancedSettings={goToAdvancedSettings}
      squareLabel={t(
        'sideload.info.image-hint',
        'Square Art (click on the image to search on SteamGridDB)'
      )}
      heroLabel={t(
        'sideload.info.cover-hint',
        'Cover/Hero Art (click on the image to search on SteamGridDB)'
      )}
      header={
        <SectionHeader
          className="sideloadImagesHeader"
          title={t('sideload.images.heading', 'Choose game cover art')}
          subtitle={t(
            'sideload.images.subheading',
            'Pick a square cover and a hero banner, or search SteamGridDB'
          )}
        />
      }
      searching={searching}
      openPickerOnMount={shouldOpenPicker ? 'square' : undefined}
    />
  )
}
