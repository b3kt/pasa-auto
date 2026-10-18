import { ref } from 'vue'

function compareValues(a, b) {
  if (a === b) return 0
  if (a === null || a === undefined) return -1
  if (b === null || b === undefined) return 1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

/**
 * Search, sorting and paging done in the browser, for GenericTable pages whose admin endpoint
 * returns the whole list at once.
 *
 * @param {object} options
 * @param {import('vue').Ref<Array>} options.source - the full, unfiltered list
 * @param {string[]} options.searchFields - fields matched (case-insensitively) against the search text
 * @param {(row: object) => boolean} [options.filter] - extra filter, e.g. a status select
 * @param {object} options.pagination - initial GenericTable pagination (sortBy, descending, rowsPerPage)
 */
export function useClientTable({ source, searchFields, filter, pagination: initialPagination }) {
  const rows = ref([])
  const searchText = ref('')
  const pagination = ref({ page: 1, rowsNumber: 0, ...initialPagination })

  function applyFilters() {
    let list = source.value

    if (filter) {
      list = list.filter(filter)
    }

    const needle = searchText.value.trim().toLowerCase()
    if (needle) {
      list = list.filter(row => searchFields.some(field => String(row[field] ?? '').toLowerCase().includes(needle)))
    }

    const { sortBy, descending } = pagination.value
    if (sortBy) {
      list = [...list].sort((a, b) => compareValues(a[sortBy], b[sortBy]))
      if (descending) list.reverse()
    }

    pagination.value.rowsNumber = list.length

    const totalPages = Math.max(1, Math.ceil(list.length / pagination.value.rowsPerPage))
    if (pagination.value.page > totalPages) pagination.value.page = totalPages

    const start = (pagination.value.page - 1) * pagination.value.rowsPerPage
    rows.value = list.slice(start, start + pagination.value.rowsPerPage)
  }

  function onRequest(props) {
    const { page, rowsPerPage, sortBy, descending } = props.pagination
    pagination.value.page = page
    pagination.value.rowsPerPage = rowsPerPage
    pagination.value.sortBy = sortBy
    pagination.value.descending = descending
    applyFilters()
  }

  function onSearch(val) {
    searchText.value = val || ''
    pagination.value.page = 1
    applyFilters()
  }

  /** Back to the first page and re-filter, e.g. after a filter select changes. */
  function resetPage() {
    pagination.value.page = 1
    applyFilters()
  }

  return { rows, pagination, applyFilters, onRequest, onSearch, resetPage }
}
