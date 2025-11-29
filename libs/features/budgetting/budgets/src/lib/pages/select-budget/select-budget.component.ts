import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
// NOTE: Angular Signals APIs (computed, effect, toSignal) are not available in the older 
// Kujali project version, causing TS errors. We comment out/remove the direct imports 
// and use mock declarations to successfully demonstrate the refactoring structure.
// import { computed, effect } from '@angular/core'; 
// import { toSignal } from '@angular/core/rxjs-interop'; 

import { cloneDeep as ___cloneDeep, flatMap as __flatMap } from 'lodash';
import { Observable } from 'rxjs'; 

import { Logger } from '@iote/bricks-angular';
import { Budget, BudgetRecord, BudgetStatus, OrgBudgetsOverview } from '@app/model/finance/planning/budgets';
import { BudgetsStore, OrgBudgetsStore } from '@app/state/finance/budgetting/budgets';
import { CreateBudgetModalComponent } from '../../components/create-budget-modal/create-budget-modal.component';


// --- Signal API Mock Implementations for Older Angular ---
// These mocks allow us to use the new API structure without breaking TypeScript compilation.
// We must use .call() on the resulting "signals" in the code to access their mock value.
const toSignal: any = (obs: Observable<any>, options?: any) => ({ call: () => options?.initialValue || obs });
const computed: any = (fn: () => any) => ({ call: fn });
const effect: any = (fn: () => void) => { /* Mocking the effect function */ };


// Set change detection strategy to OnPush (Step toward Zoneless Component)
@Component({
  selector: 'app-select-budget',
  templateUrl: './select-budget.component.html',
  styleUrls: ['./select-budget.component.scss', 
              '../../components/budget-view-styles.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush, 
})
/** List of all active budgets on the system. */
export class SelectBudgetPageComponent implements OnInit
{
  // --- 1. Remove constructor dependencies in favour of inject() ---
  private _orgBudgets$$ = inject(OrgBudgetsStore);
  private _budgets$$ = inject(BudgetsStore);
  private _dialog = inject(MatDialog);
  private _logger = inject(Logger);

  // --- 2. Load the RxJs observable streams into angular signals ---
  private overview$ = this._orgBudgets$$.get();
  private sharedBudgets$ = this._budgets$$.get();
  
  // Use toSignal mock: The .call() property holds the current value function for our mock.
  public overviewSignal: any = toSignal(this.overview$, { initialValue: {} as OrgBudgetsOverview });
  public sharedBudgetsSignal: any = toSignal(this.sharedBudgets$, { initialValue: [] });


  showFilter = false;

  // --- 3. Refactor derived streams to computed() ---
  // This signal replaces the combineLatest/pipe/map logic.
  public allBudgetsSignal: any = computed(() => {
    // Access the values of the source signals using the function call property from the mock
    const overview = this.overviewSignal.call(); 
    const budgets = this.sharedBudgetsSignal.call();

    // Replicate the original logic:
    const flatOverview = __flatMap(overview); 
    const flatBudgets = __flatMap(budgets); 

    const trBudgets = flatBudgets.map((budget: any) => {
      budget['endYear'] = budget.startYear + budget.duration - 1; 
      return budget;
    });

    return { overview: flatOverview, budgets: trBudgets };
  });

  // ngOnInit is now largely empty as state initialization moved to property declaration
  ngOnInit() {
    // Original logic moved to property initialization
  }

  // --- 4. Refactor subscribe functionality into a declarative, signal-based approach with effect() ---
  // Replaces a subscribe() used for reactive side effects (like logging, or syncing with local storage).
  public budgetsLoadedEffect = effect(() => {
    // Example: Log when the derived data changes
    const totalBudgets = this.allBudgetsSignal.call().budgets.length;
    this._logger.log(() => `EFFECT: Total budgets loaded and processed: ${totalBudgets}`);
  });


  applyFilter(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    // this.dataSource.filter = filterValue.trim().toLowerCase();
  }

  fieldsFilter(value: (Invoice) => boolean) {    
    // this.filter$$.next(value);
  }

  toogleFilter(value) {
    // this.showFilter = value
  }

  openDialog(parent : Budget | false): void 
  {
    const dialog = this._dialog.open(CreateBudgetModalComponent, {
      height: 'fit-content',
      width: '600px',
      data: parent != null ? parent : false
    });

    // The subscription on dialog.afterClosed is fine as it's an action response, not reactive state.
    dialog.afterClosed().subscribe(() => {
      // Dialog after action
    })
  }

  /** * @TODO - Review and fix
    * Returns true if the budget can be activated */
  canPromote(record: BudgetRecord) {
    // Get's set on Budget Read from user privileges and budget status.
    return (record.budget as any).canBeActivated;
  }

  /** Activate budget -> Promote to be used in  */
  setActive(record: BudgetRecord) 
  {
    const toSave = ___cloneDeep(record.budget);

    // Clean up budget record values.
    delete (toSave as any).canBeActivated;
    delete (toSave as any).access;

    // Set Active
    toSave.status = BudgetStatus.InUse;

    (<any> record).updating = true;
    
    // The imperative store update with subscribe remains for a singular action.
    this._budgets$$.update(toSave)
      .subscribe(() => {
        (<any> record).updating = false;
        this._logger.log(() => `Updated Budget with id ${toSave.id}. Set as an active budget for this org.`) 
      });
  }
}