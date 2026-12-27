/**
 * @jest-environment jsdom
 */
import { ComponentProps } from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import Carousel from '..'
import type { CarouselImage } from '..'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (
      _key: string,
      fallback: string,
      options?: Record<string, string | number>
    ) =>
      options
        ? fallback.replace(/\{\{(\w+)\}\}/g, (_match, name: string) =>
            String(options[name] ?? '')
          )
        : fallback
  })
}))

const images: CarouselImage[] = [
  { src: 'https://example.com/screenshot-1.jpg', alt: 'Screenshot 1' },
  { src: 'https://example.com/screenshot-2.jpg', alt: 'Screenshot 2' }
]

const twelveImages: CarouselImage[] = Array.from(
  { length: 12 },
  (_, index) => ({
    src: `https://example.com/screenshot-${index + 1}.jpg`,
    alt: `Screenshot ${index + 1}`
  })
)

const renderCarousel = (props: Partial<ComponentProps<typeof Carousel>> = {}) =>
  render(
    <Carousel
      images={images}
      label="Screenshots"
      autoplayInterval={0}
      {...props}
    />
  )

const openViewer = (carouselImages: CarouselImage[] = images) => {
  renderCarousel({ images: carouselImages })
  const zoom = screen.getByRole('button', { name: 'View image full screen' })
  zoom.focus()
  fireEvent.click(zoom)
  return { zoom, dialog: screen.getByRole('dialog', { name: 'Screenshots' }) }
}

describe('Carousel fullscreen viewer', () => {
  it('opens as a modal dialog portaled to the body and focuses the close button', () => {
    const { dialog } = openViewer()

    expect(dialog.parentElement).toBe(document.body)
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Close full screen view' })
    )
  })

  it('closes with Escape and returns focus to the zoom button', () => {
    const { zoom } = openViewer()

    const notPrevented = fireEvent.keyDown(document, { key: 'Escape' })

    expect(notPrevented).toBe(false)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(zoom)
  })

  it('changes the image and the counter with the arrow keys, wrapping around', () => {
    const { dialog } = openViewer()

    fireEvent.keyDown(document, { key: 'ArrowRight' })

    expect(dialog.textContent).toContain('2 of 2')
    expect(
      within(dialog).getByRole('img', { name: 'Screenshot 2' })
    ).toBeTruthy()

    fireEvent.keyDown(document, { key: 'ArrowRight' })

    expect(dialog.textContent).toContain('1 of 2')
    expect(
      within(dialog).getByRole('img', { name: 'Screenshot 1' })
    ).toBeTruthy()

    fireEvent.keyDown(document, { key: 'ArrowLeft' })

    expect(dialog.textContent).toContain('2 of 2')
  })

  it('prevents the default arrow key action while open', () => {
    openViewer()

    expect(fireEvent.keyDown(document, { key: 'ArrowRight' })).toBe(false)
    expect(fireEvent.keyDown(document, { key: 'ArrowLeft' })).toBe(false)
  })

  it('traps Tab between the viewer controls', () => {
    const { dialog } = openViewer()
    const close = within(dialog).getByRole('button', {
      name: 'Close full screen view'
    })
    const previous = within(dialog).getByRole('button', {
      name: 'Previous image'
    })
    const next = within(dialog).getByRole('button', { name: 'Next image' })

    expect(document.activeElement).toBe(close)

    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(previous)

    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(next)

    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(close)

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(next)
  })

  it('keeps the zoom control with a single image but hides the arrows', () => {
    const { dialog } = openViewer([images[0]])

    expect(
      within(dialog).queryByRole('button', { name: 'Previous image' })
    ).toBeNull()
    expect(
      within(dialog).queryByRole('button', { name: 'Next image' })
    ).toBeNull()
  })

  it('does not offer the zoom when the image failed', () => {
    renderCarousel({
      images: [{ src: 'screenshot.png', alt: 'Broken screenshot' }],
      placeholder: <span>Placeholder</span>
    })

    fireEvent.error(screen.getByRole('img', { name: 'Broken screenshot' }))

    expect(
      screen.queryByRole('button', { name: 'View image full screen' })
    ).toBeNull()
  })

  it('keeps the viewer open when the shown image fails', () => {
    const brokenImages: CarouselImage[] = [
      { src: 'screenshot-1.png', alt: 'Screenshot 1' },
      { src: 'screenshot-2.png', alt: 'Screenshot 2' }
    ]
    renderCarousel({
      images: brokenImages,
      placeholder: <span>Placeholder</span>
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'View image full screen' })
    )
    const dialog = screen.getByRole('dialog', { name: 'Screenshots' })

    fireEvent.keyDown(document, { key: 'ArrowRight' })

    // The slide behind the overlay retries the same screenshot.
    const stageImage = screen
      .getAllByRole('img', { name: 'Screenshot 2' })
      .find((element) => !dialog.contains(element))
    fireEvent.error(stageImage!)

    expect(screen.getByRole('dialog')).toBe(dialog)
    expect(dialog.textContent).toContain('2 of 2')
    expect(within(dialog).getByText('Placeholder')).toBeTruthy()
  })

  it('pauses autoplay while open and resumes from the same image', () => {
    jest.useFakeTimers()
    try {
      renderCarousel({ autoplayInterval: 1000 })

      act(() => jest.advanceTimersByTime(1000))
      expect(screen.getByRole('group').getAttribute('aria-label')).toBe(
        '2 of 2'
      )

      // Mouse input, so focus returning to the controls does not hold the
      // slideshow the way keyboard focus does.
      fireEvent.pointerDown(document.body)
      fireEvent.click(
        screen.getByRole('button', { name: 'View image full screen' })
      )

      act(() => jest.advanceTimersByTime(5000))
      expect(screen.getByRole('dialog').textContent).toContain('2 of 2')

      fireEvent.click(
        screen.getByRole('button', { name: 'Close full screen view' })
      )
      act(() => jest.advanceTimersByTime(1000))

      expect(screen.getByRole('group').getAttribute('aria-label')).toBe(
        '1 of 2'
      )
    } finally {
      jest.useRealTimers()
    }
  })

  it('scrolls the thumbnail strip sideways with the wheel', () => {
    renderCarousel({ images: twelveImages })

    const strip = document.querySelector('.Carousel__thumbnails') as HTMLElement
    Object.defineProperties(strip, {
      scrollWidth: { configurable: true, value: 1000 },
      clientWidth: { configurable: true, value: 300 },
      scrollLeft: { configurable: true, value: 0, writable: true }
    })
    const scrollBy = jest.fn()
    Object.defineProperty(strip, 'scrollBy', {
      configurable: true,
      value: scrollBy
    })

    expect(fireEvent.wheel(strip, { deltaY: 120 })).toBe(false)
    expect(scrollBy).toHaveBeenLastCalledWith({
      left: 120,
      behavior: 'instant'
    })

    // Horizontal wheels already scroll the strip natively.
    expect(fireEvent.wheel(strip, { deltaX: 120 })).toBe(true)
    expect(scrollBy).toHaveBeenCalledTimes(1)
  })

  it('lets the wheel chain when the strip is at an edge', () => {
    renderCarousel({ images: twelveImages })

    const strip = document.querySelector('.Carousel__thumbnails') as HTMLElement
    Object.defineProperties(strip, {
      scrollWidth: { configurable: true, value: 1000 },
      clientWidth: { configurable: true, value: 300 },
      scrollLeft: { configurable: true, value: 700, writable: true }
    })
    const scrollBy = jest.fn()
    Object.defineProperty(strip, 'scrollBy', {
      configurable: true,
      value: scrollBy
    })

    expect(fireEvent.wheel(strip, { deltaY: 120 })).toBe(true)
    expect(scrollBy).not.toHaveBeenCalled()

    strip.scrollLeft = 0

    expect(fireEvent.wheel(strip, { deltaY: -120 })).toBe(true)
    expect(scrollBy).not.toHaveBeenCalled()
  })

  it('does not hijack the wheel when the strip does not overflow', () => {
    renderCarousel({ images: twelveImages })

    const strip = document.querySelector('.Carousel__thumbnails') as HTMLElement

    expect(fireEvent.wheel(strip, { deltaY: 120 })).toBe(true)
  })

  it('autoplay rotates through every image, not only the visible thumbnails', () => {
    jest.useFakeTimers()
    try {
      renderCarousel({ images: twelveImages, autoplayInterval: 1000 })

      for (let step = 0; step < 5; step++) {
        act(() => jest.advanceTimersByTime(1000))
      }

      expect(screen.getByRole('group').getAttribute('aria-label')).toBe(
        '6 of 12'
      )

      for (let step = 0; step < 7; step++) {
        act(() => jest.advanceTimersByTime(1000))
      }

      expect(screen.getByRole('group').getAttribute('aria-label')).toBe(
        '1 of 12'
      )
    } finally {
      jest.useRealTimers()
    }
  })

  it('shows a loading indicator until each image has loaded', () => {
    renderCarousel({
      images: [
        { src: 'screenshot-1.png', alt: 'Screenshot 1' },
        { src: 'screenshot-2.png', alt: 'Screenshot 2' }
      ]
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'View image full screen' })
    )
    const dialog = screen.getByRole('dialog', { name: 'Screenshots' })

    expect(within(dialog).getByRole('status').textContent).toBe('Loading image')

    fireEvent.load(within(dialog).getByRole('img', { name: 'Screenshot 1' }))
    expect(within(dialog).queryByRole('status')).toBeNull()

    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(within(dialog).getByRole('status')).toBeTruthy()
    fireEvent.load(within(dialog).getByRole('img', { name: 'Screenshot 2' }))
    expect(within(dialog).queryByRole('status')).toBeNull()

    // Coming back to an image that already loaded shows no spinner again.
    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    expect(within(dialog).queryByRole('status')).toBeNull()
  })

  it('shows the placeholder when the viewer image fails', () => {
    renderCarousel({
      images: [{ src: 'screenshot-1.png', alt: 'Screenshot 1' }],
      placeholder: <span>Placeholder</span>
    })

    fireEvent.click(
      screen.getByRole('button', { name: 'View image full screen' })
    )
    const dialog = screen.getByRole('dialog', { name: 'Screenshots' })

    fireEvent.error(within(dialog).getByRole('img', { name: 'Screenshot 1' }))

    expect(within(dialog).getByText('Placeholder')).toBeTruthy()
    expect(within(dialog).queryByRole('status')).toBeNull()
  })
})
