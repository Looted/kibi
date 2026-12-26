param([string]$Name)
function Get-User([int]$Id) { function Inner-One { } }
filter Select-Even { if ($_ % 2 -eq 0) { $_ } }
function script:Do-Thing { param($a) }
function global:Get-Other { $a }
class User : Base {
  [int]$Id
  hidden [string]$Name = "x"
  User() { $this.Id = 1 }
  User([int]$id) { $this.Id = $id }
  [string] Greet([string]$n) { return $n }
  [string] Greet($n) { return "" }
}
enum Color { Red; Green }
Invoke-Expression $command
