import { TestBed } from '@angular/core/testing';
import { DuelPlayer, DuelStanding } from '@hangman/shared';
import { DuelStandingsComponent } from './duel-standings.component';

const player = (uid: string): DuelPlayer => ({
  uid,
  username: `name-${uid}`,
  rank: null,
  roundsWon: 0,
  status: 'waiting',
  connected: true,
  score: 0,
});

const standing = (uid: string, score: number, rank: number, prevRank: number | null, left = false): DuelStanding => ({
  uid,
  score,
  rank,
  prevRank,
  left,
});

function render(standings: DuelStanding[], points: Record<string, number> | null = null) {
  const fixture = TestBed.createComponent(DuelStandingsComponent);
  fixture.componentRef.setInput('standings', standings);
  fixture.componentRef.setInput('players', new Map(standings.map((s) => [s.uid, player(s.uid)])));
  fixture.componentRef.setInput('meUid', 'b');
  fixture.componentRef.setInput('points', points);
  fixture.componentRef.setInput('animate', true);
  fixture.detectChanges();
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('li.row')];
}

describe('DuelStandingsComponent', () => {
  it('slides rows from their previous places and shows rank changes', () => {
    // b overtook a and c: b was 3rd, now 1st.
    const rows = render(
      [standing('b', 50, 1, 3), standing('a', 40, 2, 1), standing('c', 30, 3, 2)],
      { a: 0, b: 29, c: 12 },
    );
    expect(rows.map((r) => r.style.getPropertyValue('--from'))).toEqual(['2', '-1', '-1']);
    expect(rows[0]!.classList).toContain('me');
    expect(rows[0]!.querySelector('.change.up')?.textContent?.trim()).toBe('2');
    expect(rows[1]!.querySelector('.change.down')?.textContent?.trim()).toBe('1');
    expect(rows.map((r) => r.querySelector('.points')?.textContent?.trim())).toEqual(['+29', '+0', '+12']);
    expect(rows.map((r) => r.querySelector('.name')?.textContent)).toEqual([
      expect.stringContaining('name-b'),
      expect.stringContaining('name-a'),
      expect.stringContaining('name-c'),
    ]);
  });

  it('does not animate the first standings, and shows shared ranks and players who left', () => {
    const rows = render([standing('a', 20, 1, null), standing('b', 20, 1, null), standing('c', 90, 3, null, true)]);
    expect(rows.map((r) => r.classList.contains('animate'))).toEqual([false, false, false]);
    expect(rows.map((r) => r.querySelector('.rank')?.textContent?.trim())).toEqual(['1', '1', '3']);
    expect(rows[2]!.classList).toContain('left');
    expect(rows[0]!.querySelector('.points')).toBeNull();
  });
});
