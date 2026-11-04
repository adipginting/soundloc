import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Waveform from './Waveform.vue'

describe('Waveform', () => {
  it('renders the requested number of bars', () => {
    const wrapper = mount(Waveform, { props: { bars: 12, progress: 0 } })
    expect(wrapper.findAll('.waveform__bar')).toHaveLength(12)
    expect(wrapper.findAll('.waveform__bar--active')).toHaveLength(0)
  })

  it('marks the played portion as active', () => {
    const wrapper = mount(Waveform, { props: { bars: 10, progress: 0.5 } })
    expect(wrapper.findAll('.waveform__bar--active')).toHaveLength(5)
  })
})
