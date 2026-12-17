import { useEffect, useState } from 'react'
import { expect } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'
import heroicCard from 'frontend/assets/heroic_card.jpg'
import HeroicIcon from 'frontend/assets/heroic-icon.svg?react'

import StoreBadge from '../StoreBadge'
import Carousel, { type CarouselImage } from '.'

const HUES = [190, 280, 20, 140, 330, 45]

function placeholder(index: number) {
  const hue = HUES[index % HUES.length]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 70% 45%)"/><stop offset="1" stop-color="hsl(${hue + 40} 70% 20%)"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><text x="800" y="480" font-family="sans-serif" font-size="96" fill="white" text-anchor="middle">Screenshot ${index + 1}</text></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

const screenshots: CarouselImage[] = Array.from({ length: 8 }, (_, index) => ({
  src: placeholder(index),
  alt: `Example game screenshot ${index + 1}`
}))

const meta = {
  title: 'Media/Carousel',
  component: Carousel,
  args: {
    images: screenshots,
    label: 'Example game screenshots'
  },
  render: (args) => (
    <div style={{ maxWidth: '34rem' }}>
      <Carousel {...args} />
    </div>
  )
} satisfies Meta<typeof Carousel>

export default meta

type Story = StoryObj<typeof meta>

export const Default: Story = {}

export const WithoutAutoplay: Story = {
  args: { autoplayInterval: 0 }
}

export const FewImages: Story = {
  args: { images: screenshots.slice(0, 3) }
}

export const SingleImage: Story = {
  args: { images: screenshots.slice(0, 1) }
}

export const WithBadge: Story = {
  args: {
    badge: <StoreBadge runner="legendary" title="Epic Games" />
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('img', { name: 'Epic Games' })
    ).toBeInTheDocument()
  }
}

export const FallbackArtwork: Story = {
  args: {
    images: [
      { src: heroicCard, alt: 'Heroic Games Launcher logo', fit: 'contain' }
    ]
  }
}

export const SelectingAThumbnailShowsThatImage: Story = {
  args: { autoplayInterval: 0 },
  play: async ({ canvas, userEvent }) => {
    const third = canvas.getByRole('button', { name: 'Show image 3' })
    await userEvent.click(third)

    await expect(third).toHaveAttribute('aria-current', 'true')
    await expect(
      canvas.getByRole('group', { name: '3 of 8' })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('img', { name: 'Example game screenshot 3' })
    ).toBeInTheDocument()
  }
}

export const ClickingAThumbnailKeepsTheSlideshowPlaying: Story = {
  args: { autoplayInterval: 300 },
  play: async ({ canvas, userEvent }) => {
    await userEvent.hover(canvas.getByRole('group', { name: '1 of 8' }))
    await userEvent.click(canvas.getByRole('button', { name: 'Show image 3' }))

    await expect(
      await canvas.findByRole('group', { name: '4 of 8' }, { timeout: 2000 })
    ).toBeInTheDocument()
    await expect(
      canvas.getByRole('button', { name: 'Pause slideshow' })
    ).toBeInTheDocument()
  }
}

export const PauseStopsTheSlideshow: Story = {
  play: async ({ canvas, userEvent }) => {
    const pause = canvas.getByRole('button', { name: 'Pause slideshow' })
    await userEvent.click(pause)

    await expect(
      canvas.getByRole('button', { name: 'Play slideshow' })
    ).toBeInTheDocument()
  }
}

export const SingleImageShowsOnlyZoom: Story = {
  args: { images: screenshots.slice(0, 1) },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('button', { name: 'View image full screen' })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole('button', { name: 'Pause slideshow' })
    ).not.toBeInTheDocument()
  }
}

function LateScreenshots() {
  const [images, setImages] = useState(screenshots.slice(0, 1))

  useEffect(() => {
    const timer = window.setTimeout(() => setImages(screenshots), 50)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <div style={{ maxWidth: '34rem' }}>
      <Carousel
        images={images}
        label="Example game screenshots"
        autoplayInterval={300}
      />
    </div>
  )
}

export const StartsPlayingWhenMoreImagesArrive: Story = {
  render: () => <LateScreenshots />,
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('button', { name: 'Pause slideshow' })
    ).toBeInTheDocument()
    await expect(
      await canvas.findByRole('group', { name: '2 of 8' }, { timeout: 2000 })
    ).toBeInTheDocument()
  }
}

export const KeyboardFocusHoldsTheCurrentImage: Story = {
  args: { autoplayInterval: 300 },
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await userEvent.tab()
    await expect(
      canvas.getByRole('button', { name: 'Pause slideshow' })
    ).toHaveFocus()

    await new Promise((resolve) => window.setTimeout(resolve, 900))
    await expect(
      canvas.getByRole('group', { name: '1 of 8' })
    ).toBeInTheDocument()
  }
}

export const OnlyFiveThumbnailsShow: Story = {
  args: { autoplayInterval: 0 },
  play: async ({ canvasElement }) => {
    const list = canvasElement.querySelector('.Carousel__thumbnails')
    const thumbnails = canvasElement.querySelectorAll('.Carousel__thumbnail')
    const listRight = list!.getBoundingClientRect().right
    const stageRight = canvasElement
      .querySelector('.Carousel__stage')!
      .getBoundingClientRect().right

    await expect(listRight).toBeCloseTo(stageRight, 0)
    await expect(
      thumbnails[4].getBoundingClientRect().right
    ).toBeLessThanOrEqual(listRight + 0.5)
    await expect(
      thumbnails[5].getBoundingClientRect().left
    ).toBeGreaterThanOrEqual(listRight)
  }
}

export const EmptyWithPlaceholder: Story = {
  args: {
    images: [],
    placeholder: (
      <HeroicIcon role="img" aria-label="Heroic Games Launcher logo" />
    ),
    badge: <StoreBadge runner="sideload" title="Sideloaded" />
  },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('img', { name: 'Heroic Games Launcher logo' })
    ).toBeInTheDocument()
    await expect(canvas.queryAllByRole('button')).toHaveLength(0)
  }
}

export const BrokenImageShowsPlaceholder: Story = {
  args: {
    autoplayInterval: 0,
    images: [
      { src: 'data:image/png;base64,broken', alt: 'Broken screenshot' },
      ...screenshots.slice(1, 3)
    ],
    placeholder: (
      <HeroicIcon role="img" aria-label="Heroic Games Launcher logo" />
    )
  },
  play: async ({ canvas }) => {
    await expect(
      await canvas.findByRole('img', { name: 'Heroic Games Launcher logo' })
    ).toBeInTheDocument()
    await expect(
      canvas.queryByRole('img', { name: 'Broken screenshot' })
    ).not.toBeInTheDocument()
  }
}
