/**
 * @jest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { GameInfo } from 'common/types'
import GameContext from '../../../GameContext'
import type { GameContextType } from 'frontend/types'
import Description from '../Description'

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key
  })
}))

const renderDescription = (
  gameInfo: Partial<GameInfo>,
  gameExtraInfo: GameContextType['gameExtraInfo'] = null
) =>
  render(
    <GameContext.Provider
      value={
        {
          gameInfo,
          gameExtraInfo
        } as GameContextType
      }
    >
      <Description />
    </GameContext.Provider>
  )

describe('GamePage Description', () => {
  it('falls back to the description cached on the game info', () => {
    renderDescription({
      extra: {
        about: {
          description: 'Dive deep into dungeons.',
          shortDescription: ''
        },
        reqs: []
      }
    })

    expect(screen.getByText('Dive deep into dungeons.')).toBeTruthy()
    expect(screen.queryByText('No description available')).toBeNull()
  })

  it('keeps showing the extra info description when it is loaded', () => {
    renderDescription(
      {
        extra: {
          about: {
            description: 'Stale description',
            shortDescription: ''
          },
          reqs: []
        }
      },
      {
        about: {
          description: 'Fresh description from getExtraInfo',
          shortDescription: ''
        },
        reqs: []
      }
    )

    expect(screen.getByText('Fresh description from getExtraInfo')).toBeTruthy()
  })

  it('shows the empty-state copy when no description exists', () => {
    renderDescription({})

    expect(screen.getByText('No description available')).toBeTruthy()
  })
})
