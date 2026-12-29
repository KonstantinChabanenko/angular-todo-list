import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  imports: [FormsModule],
  selector: 'app-todo-list',
  styleUrl: './todo-list.css',
  templateUrl: './todo-list.html',
})
export class TodoList {
  items = ['Item 1, Item 2, Item 3, Item 4, Item 5'];
  todoItemContent = '';
  handleSubmit() {
    this.items.push(this.todoItemContent);
  }
}
