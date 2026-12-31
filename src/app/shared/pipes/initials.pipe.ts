import { Pipe, PipeTransform } from '@angular/core';

/** "Somchai Kaewsri" → "SK", "Admin" → "A" */
@Pipe({ name: 'initials' })
export class InitialsPipe implements PipeTransform {
  transform(name: string | null | undefined): string {
    const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
    const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    return picked.map((w) => [...w][0].toUpperCase()).join('');
  }
}
