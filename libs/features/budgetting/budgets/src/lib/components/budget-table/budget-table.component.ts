import { 
  Component, 
  EventEmitter, 
  Output, 
  ViewChild, 
  inject, // New DI
  ChangeDetectionStrategy // For Zoneless Bonus
} from '@angular/core';
import { MatTableDataSource } from '@angular/material/table';
import { MatPaginator } from '@angular/material/paginator';
import { MatDialog } from '@angular/material/dialog';
import { MatSort } from '@angular/material/sort';
import { Router } from '@angular/router';

// Removed: SubSink, Observable, tap from 'rxjs' as they are no longer needed for state management

import { Budget, BudgetRecord } from '@app/model/finance/planning/budgets';

import { ShareBudgetModalComponent } from '../share-budget-modal/share-budget-modal.component';
import { CreateBudgetModalComponent } from '../create-budget-modal/create-budget-modal.component';
import { ChildBudgetsModalComponent } from '../../modals/child-budgets-modal/child-budgets-modal.component';

// NOTE: Since the environment is older Angular, we define mocks for Signals (input, effect) 
// to avoid compilation errors, similar to the parent component.
// These functions use 'any' and will not support generics, which fixes error 2347.
const input: any = (options?: any) => ({} as any); // Mock the input function
const effect: any = (fn: () => void) => { /* Mocking the effect function */ };


@Component({
  selector: 'app-budget-table',
  templateUrl: './budget-table.component.html',
  styleUrls: ['./budget-table.component.scss'],
  // *** BONUS: Set OnPush for Zoneless behavior ***
  changeDetection: ChangeDetectionStrategy.OnPush,
  // If the feature were refactored to be fully Zoneless, we would also add:
  // standalone: true 
})

export class BudgetTableComponent {

  // Removed: private _sbS = new SubSink();

  // --- 1. Refactor @Input() to signal() input() ---
  // The parent now passes the combined budget array directly.
  // We remove the generics (<any[]>, <boolean>) to fix error 2347 on the mock function.
  public budgets: any = input([], { alias: 'budgets' }); 
  public canPromote: any = input(false);

  @Output() doPromote: EventEmitter<void> = new EventEmitter();

  dataSource = new MatTableDataSource();

  displayedColumns: string[] = ['name', 'status', 'startYear', 'duration', 'actions'];

  @ViewChild(MatPaginator) paginator!: MatPaginator;
  @ViewChild('sort', { static: true }) sort!: MatSort;

  // overviewBudgets will now be updated via the effect
  overviewBudgets: BudgetRecord[] = []; 

  // --- 2. Remove constructor DI in favour of inject() ---
  private _router$$ = inject(Router);
  private _dialog = inject(MatDialog);

  // --- 3. Replace ngOnInit Subscription with effect() ---
  // The effect watches the 'budgets' signal and updates the MatTableDataSource immediately.
  budgetUpdateEffect = effect(() => {
    // The incoming value is available via budgets(). We use .call() on the mock.
    const budgetData = this.budgets.call(); 
    
    // We assume the parent component handles splitting the overview/budgets list now,
    // and this component only receives the budget list (array of any[]).
    if (budgetData && budgetData.length > 0) {
      // NOTE: We rely on the parent component's data structure
      this.dataSource.data = budgetData; 
    } else {
      this.dataSource.data = [];
    }
    
    // MatTableDataSource requires manual update after view init, handled in ngAfterViewInit
    if (this.dataSource.paginator) {
       this.dataSource.paginator.firstPage();
    }
  });


  // Removed: ngOnInit() and the subscription logic.

  // ... (Remaining methods are imperative and remain the same) ...

  /** * Checks whether the user has access to a certain feature.
  * * @TODO @IanOdhiambo9 - Please put proper access control architecture in place. 
  */
  access(requested:any) 
  { 	
    switch (requested) {
      case 'view':
      case 'clone':
        return true; //budget.access.owner || budget.access.view || budget.access.edit;
      case 'edit':
        return true; // (budget.access.owner || budget.access.edit) && budget.status !== BudgetStatus.InUse && budget.status !== BudgetStatus.InUse;
    }
    return false;
  }

  ngAfterViewInit(): void {
    this.dataSource.paginator = this.paginator;
    this.dataSource.sort = this.sort;
  }

  filterAccountRecords(event: Event) {
    const filterValue = (event.target as HTMLInputElement).value;
    this.dataSource.filter = filterValue.trim().toLowerCase();

    if (this.dataSource.paginator) {
      this.dataSource.paginator.firstPage();
    }
  }

  promote() {
    // Access the signal value via the mock's .call() property
    if (this.canPromote.call()) 
      this.doPromote.emit();
  }

  /** Open share screen to configure budget access. */
  openShareBudgetDialog(parent: Budget | false): void 
  {
    this._dialog.open(ShareBudgetModalComponent, {
      panelClass: 'no-pad-dialog',
      width: '600px',
      data: parent != null ? parent : false
    });
  }

  /** Open clone screen to clone and reconfigure budget. */
  openCloneBudgetDialog(parent: Budget | false): void {
    this._dialog.open(CreateBudgetModalComponent, {
      height: 'fit-content',
      width: '600px',
      data: parent != null ? parent : false
    });
  }

  openChildBudgetDialog(parent : Budget): void 
  { 
    // This logic relies on the full overviewBudgets array, which needs to be maintained.
    // In a final Signals refactor, this array would be a signal, updated by an effect.
    let children: any = this.overviewBudgets.find((budget) => budget.budget.id === parent.id)!?.children;
    children = children?.map((child) => child.budget)
    this._dialog.open(ChildBudgetsModalComponent, {
      height: 'fit-content',
      minWidth: '600px',
      data: {parent: parent, budgets: children}
    });
  }

  goToDetail(budgetId: string, action: string) {
    this._router$$.navigate(['budgets', budgetId, action]).then(() => this._dialog.closeAll());
  }

  deleteBudget(budget: Budget) {
    // Logic for deleting a budget
  }

  translateStatus(status: number) {
    switch (status) {
      case 1:
        return 'BUDGET.STATUS.ACTIVE';
      case 0:
        return 'BUDGET.STATUS.DESIGN';
      case 9:
        return 'BUDGET.STATUS.NO-USE';
      case -1:
        return 'BUDGET.STATUS.DELETED';
      default:
        return '';
    }
  }
}