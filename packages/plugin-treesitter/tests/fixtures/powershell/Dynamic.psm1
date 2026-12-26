Invoke-Expression "function Dyn { 1 }"
iex 'class Late { }'
New-Item -Path function: -Name Foo -Value $block
New-Item function:\Bar -Value $block
Set-Item -Path "Function:Baz" -Value $block
ni function:Short -Value $block
New-Item -ItemType File -Path ./function.txt
function Get-Name { 1 }
function GET-NAME { 2 }
