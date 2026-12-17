/**
 * @jest-environment jsdom
 */
import heroicCard from 'frontend/assets/heroic_card.jpg'
import EpicLogo from 'frontend/assets/epic-logo.svg?react'

it('maps plain assets to urls and ?react assets to components', () => {
  expect(typeof heroicCard).toBe('string')
  expect(typeof EpicLogo).toBe('function')
})
