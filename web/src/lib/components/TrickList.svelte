<script lang="ts">
  import { TRICKS, trickLevel, type PetState } from '@2tamago/core';
  import { trickLabel } from '#lib/texts.ts';

  let { tricks }: { tricks: PetState['tricks'] } = $props();
</script>

<ul class="tricks">
  {#each TRICKS as id (id)}
    <li>
      <span>{trickLabel(id)}</span>
      <span aria-hidden="true">
        {'★'.repeat(trickLevel(tricks[id]))}{'☆'.repeat(3 - trickLevel(tricks[id]))}
      </span>
    </li>
  {/each}
</ul>

<style>
  .tricks {
    list-style: none;
    padding: 0;
    margin: 0 auto;
    max-width: 18rem;
    display: grid;
    gap: 0.2rem;
  }
  .tricks li {
    display: flex;
    justify-content: space-between;
  }
</style>
