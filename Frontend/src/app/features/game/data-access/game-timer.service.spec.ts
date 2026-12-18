import { TestBed } from '@angular/core/testing';
import { GameTimerService } from './game-timer.service';

describe('GameTimerService', () => {
  let timer: GameTimerService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [GameTimerService] });
    timer = TestBed.inject(GameTimerService);
  });

  afterEach(() => vi.useRealTimers());

  it('counts down to the deadline and reports progress', () => {
    timer.run(Date.now() + 10_000, 10, () => {});
    expect(timer.secondsLeft()).toBe(10);
    vi.advanceTimersByTime(4000);
    expect(timer.secondsLeft()).toBe(6);
    expect(timer.progress()).toBe(40);
  });

  it('follows the wall clock (e.g. after the tab was throttled or the machine slept)', () => {
    timer.run(Date.now() + 30_000, 60, () => {});
    vi.setSystemTime(Date.now() + 20_000); // time passed without ticks
    vi.advanceTimersByTime(250);
    expect(timer.secondsLeft()).toBe(10);
  });

  it('asks to expire once it reaches zero, until stopped', () => {
    const onExpire = vi.fn();
    timer.run(Date.now() + 3000, 60, onExpire);
    vi.advanceTimersByTime(3000);
    expect(onExpire).toHaveBeenCalled();
    expect(timer.secondsLeft()).toBe(0);
    timer.stop();
    const calls = onExpire.mock.calls.length;
    vi.advanceTimersByTime(10_000);
    expect(onExpire).toHaveBeenCalledTimes(calls);
  });

  it('stop() cancels a running countdown', () => {
    const onExpire = vi.fn();
    timer.run(Date.now() + 3000, 60, onExpire);
    timer.stop();
    vi.advanceTimersByTime(10_000);
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('flags the last ten seconds', () => {
    timer.run(Date.now() + 11_000, 60, () => {});
    expect(timer.isLow()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(timer.isLow()).toBe(true);
  });
});
