---
"@repo/component-probe": patch
---

Vue's wrapper of a lazily loaded component (`AsyncComponentWrapper`, as `defineAsyncComponent` and Nuxt's `Lazy…` components make) is no longer taken as a component. The element takes the name of the component that loaded, or none.
