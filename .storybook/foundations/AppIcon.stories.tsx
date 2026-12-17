import type { CSSProperties, ReactNode } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'

import appIcon from 'frontend/assets/brand/heroic-app-icon.svg'
import macIcon from 'frontend/assets/brand/heroic-app-icon-macos.svg'
import trayLight from 'frontend/assets/brand/heroic-tray-icon-light.svg'
import trayDark from 'frontend/assets/brand/heroic-tray-icon-dark.svg'

import { Page, Section } from './TokenPreview'

const SYSTEM_SURFACES = {
  light: '#ECECEC',
  dark: '#1E1E1E',
  dock: 'rgba(246, 246, 246, 0.36)',
  desktop: 'linear-gradient(135deg, #3B4F6B 0%, #7A5C8F 100%)'
}

const row: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-end',
  flexWrap: 'wrap',
  gap: '1.5rem'
}

const caption: CSSProperties = {
  fontSize: '0.75rem',
  color: 'var(--on-panel-muted)',
  textAlign: 'center'
}

function Swatch({
  background,
  children
}: {
  background: string
  children: ReactNode
}) {
  return (
    <div
      style={{
        ...row,
        background,
        borderRadius: '0.75rem',
        padding: '1.5rem'
      }}
    >
      {children}
    </div>
  )
}

function Sized({
  src,
  alt,
  size,
  label = `${size}px`
}: {
  src: string
  alt: string
  size: number
  label?: string
}) {
  return (
    <figure style={{ margin: 0, display: 'grid', gap: '0.5rem' }}>
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        style={{ display: 'block', margin: '0 auto' }}
      />
      <figcaption style={caption}>{label}</figcaption>
    </figure>
  )
}

const APP_SIZES = [16, 24, 32, 48, 64, 128, 256]
const TRAY_SIZES = [16, 20, 22, 32]

const meta = {
  title: 'Foundations/App icon',
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'Official Heroic app icon and its platform variants. Sources live in src/frontend/assets/brand; every PNG, ICO and ICNS in public/ is rendered from them. The sidebar keeps its own theme-aware mark.'
      }
    }
  }
} satisfies Meta

export default meta

type Story = StoryObj<typeof meta>

export const Overview: Story = {
  render: () => (
    <Page>
      <Section
        title="Variants"
        description="Where each file ends up once Heroic is packaged."
      >
        <div style={row}>
          <Sized
            src={appIcon}
            alt="Official app icon"
            size={128}
            label="Official · Windows, Linux, window icon"
          />
          <Sized
            src={macIcon}
            alt="macOS app icon"
            size={128}
            label="macOS · Dock, Finder, Launchpad"
          />
          <Swatch background={SYSTEM_SURFACES.dark}>
            <Sized
              src={trayLight}
              alt="Tray icon for dark bars"
              size={64}
              label="Tray · default"
            />
          </Swatch>
          <Swatch background={SYSTEM_SURFACES.light}>
            <Sized
              src={trayDark}
              alt="Tray icon for light bars"
              size={64}
              label="Tray · dark icon setting"
            />
          </Swatch>
        </div>
      </Section>
    </Page>
  ),
  play: async ({ canvas }) => {
    for (const name of [
      'Official app icon',
      'macOS app icon',
      'Tray icon for dark bars',
      'Tray icon for light bars'
    ]) {
      const image = canvas.getByRole<HTMLImageElement>('img', { name })
      await expect(image).toBeInTheDocument()
      await image.decode()
      await expect(image.naturalWidth).toBeGreaterThan(0)
    }
  }
}

export const Official: Story = {
  render: () => (
    <Page>
      <Section
        title="Official · Windows and Linux"
        description="Transparent artwork with no background plate, used for the Windows installer and taskbar, the Linux icon set, Flatpak and the window icon."
      >
        {[SYSTEM_SURFACES.light, SYSTEM_SURFACES.dark].map((background) => (
          <Swatch key={background} background={background}>
            {APP_SIZES.map((size) => (
              <Sized
                key={size}
                src={appIcon}
                alt={`Official app icon at ${size}px`}
                size={size}
              />
            ))}
          </Swatch>
        ))}
      </Section>
    </Page>
  )
}

export const MacOS: Story = {
  name: 'macOS',
  render: () => (
    <Page>
      <Section
        title="macOS"
        description="Same artwork sized to Apple's icon grid: the glyph fills the 824px body inside the 1024px canvas with no background plate, so it matches the size of the other Dock icons."
      >
        <Swatch background={SYSTEM_SURFACES.desktop}>
          <div
            style={{
              ...row,
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.5rem',
              borderRadius: '1.5rem',
              background: SYSTEM_SURFACES.dock,
              backdropFilter: 'blur(20px)'
            }}
          >
            {[0, 1].map((index) => (
              <span
                key={index}
                aria-hidden="true"
                style={{
                  width: 64,
                  height: 64,
                  boxSizing: 'border-box',
                  padding: 6,
                  display: 'block'
                }}
              >
                <span
                  style={{
                    display: 'block',
                    width: '100%',
                    height: '100%',
                    borderRadius: '22.5%',
                    background: index ? '#2F80ED' : '#F2994A'
                  }}
                />
              </span>
            ))}
            <img src={macIcon} alt="macOS app icon in the Dock" width={64} />
          </div>
        </Swatch>
        <div style={row}>
          {[16, 32, 64, 128, 256].map((size) => (
            <Sized
              key={size}
              src={macIcon}
              alt={`macOS app icon at ${size}px`}
              size={size}
            />
          ))}
        </div>
      </Section>
    </Page>
  )
}

export const Tray: Story = {
  render: () => (
    <Page>
      <Section
        title="Tray · default"
        description="White shield for dark menu bars and taskbars."
      >
        <Swatch background={SYSTEM_SURFACES.dark}>
          {TRAY_SIZES.map((size) => (
            <Sized
              key={size}
              src={trayLight}
              alt={`Default tray icon at ${size}px`}
              size={size}
            />
          ))}
        </Swatch>
      </Section>
      <Section
        title="Tray · dark icon setting"
        description="Black shield, used when Use Dark Tray Icon is on, for light menu bars and taskbars."
      >
        <Swatch background={SYSTEM_SURFACES.light}>
          {TRAY_SIZES.map((size) => (
            <Sized
              key={size}
              src={trayDark}
              alt={`Dark tray icon at ${size}px`}
              size={size}
            />
          ))}
        </Swatch>
      </Section>
    </Page>
  )
}
