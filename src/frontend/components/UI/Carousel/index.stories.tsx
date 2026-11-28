import { expect } from 'storybook/test'
import type { Meta, StoryObj } from '@storybook/react-vite'
import heroicCard from 'frontend/assets/heroic_card.jpg'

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

export const NextAndPreviousWrapAround: Story = {
  args: { autoplayInterval: 0 },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Previous image' })
    )
    await expect(
      canvas.getByRole('group', { name: '8 of 8' })
    ).toBeInTheDocument()

    await userEvent.click(canvas.getByRole('button', { name: 'Next image' }))
    await expect(
      canvas.getByRole('group', { name: '1 of 8' })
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

export const SingleImageHasNoControls: Story = {
  args: { images: screenshots.slice(0, 1) },
  play: async ({ canvas }) => {
    await expect(canvas.queryAllByRole('button')).toHaveLength(0)
  }
}
