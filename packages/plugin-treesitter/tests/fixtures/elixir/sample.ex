defmodule Acme.Accounts do
  @moduledoc "x"
  @limit 10

  defstruct [:id, :name]

  defguard is_positive(x) when is_integer(x) and x > 0

  @doc "Gets"
  # by id
  @spec get(integer) :: any
  def get(id) when id > 0, do: lookup(id)
  def get(_), do: nil

  def list, do: []
  def list(opts \\ []), do: opts

  defp lookup(id) do
    Repo.get(id)
  end

  def a + b, do: 1
  def -a, do: a
  defmacrop helper(), do: nil
  defdelegate size(map), to: Map

  defmacro __using__(opts) do
    quote do
      def injected, do: unquote(opts)
    end
  end

  def unquote(name)(x), do: x
  def unquote(other), do: 1
  def many(unquote_splicing(args)), do: 1
  defmodule unquote(dynamic) do
    def lost, do: 1
  end
  for n <- [:a] do
    def unquote(n)(), do: 1
  end

  defmodule Inner do
    def x(), do: 1
  end

  if Mix.env() == :test do
    def test_only, do: 1
  end

  defimpl String.Chars do
    def to_string(_), do: ""
  end

  defimpl Jason.Encoder, for: __MODULE__ do
    def encode(_, _), do: ""
  end
end

defmodule Acme.Error do
  defexception [:message]

  defmacro __using__(_) do
    quote do
      import Acme.Error
    end
  end
end

defmodule :legacy do
end

defprotocol Size do
  @doc "size"
  def size(data)
end

defimpl Size, for: Map do
  def size(map), do: map_size(map)
end

defimpl Size, for: [List, Tuple] do
  def size(x), do: 0
end

defimpl Orphan do
  def ignored, do: 1
end

def outside, do: 1
